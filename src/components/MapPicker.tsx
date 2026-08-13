import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { cn, inputClass } from '~/components/ui';
import { ExtraIcon } from '~/components/icons-extra';

/**
 * Latitude/longitude with a map instead of two bare number boxes: drop the pin
 * by clicking, drag it to fine-tune, search a place name (OpenStreetMap's
 * Nominatim, biased to Iraq), or take the browser's own location. The numbers
 * stay visible and editable — they are the stored truth, the map is a hand on
 * them — and they keep their form names so the generic submit path reads them
 * exactly as before.
 *
 * Loaded lazily via `React.lazy`: only the Directory collections carry GPS
 * fields, and Leaflet should not be in the bundle for everyone else.
 */

const IRAQ_CENTER: L.LatLngTuple = [33.3152, 44.3661];
const COUNTRY_ZOOM = 6;
const PLACE_ZOOM = 16;

interface SearchHit {
  display_name: string;
  lat: string;
  lon: string;
}

function parseCoord(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

const pinIcon = L.divIcon({
  className: '',
  html: '<span class="map-pin"></span>',
  iconSize: [26, 26],
  iconAnchor: [13, 24],
});

export default function MapPicker({
  latName,
  lonName,
  lat,
  lon,
  onChange,
  errors,
}: {
  latName: string;
  lonName: string;
  lat: string;
  lon: string;
  onChange: (lat: string, lon: string) => void;
  errors?: { lat?: string; lon?: string };
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const latNum = parseCoord(lat);
  const lonNum = parseCoord(lon);

  function place(nextLat: number, nextLon: number, view?: number) {
    onChangeRef.current(nextLat.toFixed(6), nextLon.toFixed(6));
    if (view && mapRef.current) mapRef.current.setView([nextLat, nextLon], view);
  }

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const hasPoint = latNum !== null && lonNum !== null;
    const map = L.map(containerRef.current, {
      center: hasPoint ? [latNum, lonNum] : IRAQ_CENTER,
      zoom: hasPoint ? PLACE_ZOOM : COUNTRY_ZOOM,
      scrollWheelZoom: false, // A page scroll must not turn into a zoom.
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);

    map.on('click', (event: L.LeafletMouseEvent) => {
      place(event.latlng.lat, event.latlng.lng);
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Mount-only: the marker-sync effect below owns every later update.
  }, []);

  // The pin follows the numbers, whatever moved them — typing, click, search.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (latNum === null || lonNum === null) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      const marker = L.marker([latNum, lonNum], { icon: pinIcon, draggable: true });
      marker.on('dragend', () => {
        const at = marker.getLatLng();
        place(at.lat, at.lng);
      });
      marker.addTo(map);
      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng([latNum, lonNum]);
    }
  }, [latNum, lonNum]);

  async function runSearch() {
    const q = query.trim();
    if (!q || searching) return;
    setSearching(true);
    setSearchError(null);
    setHits([]);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=iq&accept-language=ar,en&q=${encodeURIComponent(q)}`;
      const response = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error();
      const found = (await response.json()) as SearchHit[];
      if (!found.length) setSearchError('Nothing found — try a broader name, or click the map.');
      setHits(found);
    } catch {
      setSearchError('The place search did not respond. Click the map to set the pin instead.');
    } finally {
      setSearching(false);
    }
  }

  function locateMe() {
    setSearchError(null);
    navigator.geolocation?.getCurrentPosition(
      (position) => place(position.coords.latitude, position.coords.longitude, PLACE_ZOOM),
      () => setSearchError('Could not read this device’s location.'),
    );
  }

  return (
    <div>
      <p className="mb-1 text-sm font-medium text-body">Location</p>
      <div className="border border-line">
        <div className="flex flex-wrap items-center gap-2 border-b border-line-soft bg-panel-soft px-2.5 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <input
              type="text"
              dir="auto"
              value={query}
              placeholder="Search a place or address…"
              aria-label="Search for a place"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void runSearch();
                }
              }}
              className={cn(inputClass, 'min-w-32 flex-1 px-2 py-1.5 text-xs')}
            />
            <button
              type="button"
              onClick={() => void runSearch()}
              disabled={searching}
              className="border border-line bg-panel px-2.5 py-1.5 text-xs font-semibold text-body transition-colors duration-150 hover:border-accent hover:text-accent disabled:opacity-50"
            >
              {searching ? 'Searching…' : 'Search'}
            </button>
          </div>
          <button
            type="button"
            onClick={locateMe}
            title="Use this device's location"
            className="inline-flex items-center gap-1.5 border border-line bg-panel px-2.5 py-1.5 text-xs font-semibold text-body transition-colors duration-150 hover:border-accent hover:text-accent"
          >
            <ExtraIcon name="crosshair" className="size-3.5" />
            My location
          </button>
        </div>

        {searchError ? (
          <p className="border-b border-line-soft px-3 py-2 text-xs text-warn-text">{searchError}</p>
        ) : null}

        {hits.length ? (
          <ul className="max-h-40 overflow-y-auto border-b border-line-soft bg-panel text-xs">
            {hits.map((hit) => (
              <li key={`${hit.lat},${hit.lon}`}>
                <button
                  type="button"
                  onClick={() => {
                    place(Number(hit.lat), Number(hit.lon), PLACE_ZOOM);
                    setHits([]);
                    setQuery('');
                  }}
                  className="block w-full truncate px-3 py-1.5 text-start text-body transition-colors duration-150 hover:bg-panel-soft"
                >
                  {hit.display_name}
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div ref={containerRef} className="h-64 w-full sm:h-72" aria-label="Map — click to set the pin" />

        <div className="grid grid-cols-2 gap-3 border-t border-line-soft px-3 py-2.5">
          <div>
            <label htmlFor={latName} className="mb-1 block text-xs font-medium text-muted">
              Latitude
            </label>
            <input
              id={latName}
              name={latName}
              type="number"
              step="any"
              dir="ltr"
              value={lat}
              onChange={(event) => onChange(event.target.value, lon)}
              className={cn(inputClass, 'px-2 py-1.5 text-xs tabular-nums', errors?.lat && 'border-danger')}
            />
            {errors?.lat ? <p className="mt-1 text-xs text-danger-text">{errors.lat}</p> : null}
          </div>
          <div>
            <label htmlFor={lonName} className="mb-1 block text-xs font-medium text-muted">
              Longitude
            </label>
            <input
              id={lonName}
              name={lonName}
              type="number"
              step="any"
              dir="ltr"
              value={lon}
              onChange={(event) => onChange(lat, event.target.value)}
              className={cn(inputClass, 'px-2 py-1.5 text-xs tabular-nums', errors?.lon && 'border-danger')}
            />
            {errors?.lon ? <p className="mt-1 text-xs text-danger-text">{errors.lon}</p> : null}
          </div>
        </div>
      </div>
      <p className="mt-1 text-xs text-muted">
        Click the map or drag the pin — or paste coordinates into the boxes.
      </p>
    </div>
  );
}
