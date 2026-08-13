# Irshad admin

The staff CMS for [Irshad](../irshad-frontend) — a trilingual (English / Arabic /
Kurdish) guide to Iraqi government procedures — rebuilt as a client-rendered
single-page app.

It replaces the `(admin)` route group in the Next.js app. Same PocketBase
backend, same collection registry, same records; different runtime.

| | |
|---|---|
| Build tool | Vite 7 |
| UI | React 19, TypeScript strict |
| Routing | TanStack Router (code-based) |
| Data | TanStack Query over the PocketBase JS SDK |
| Styling | Tailwind CSS v4, light/dark |
| Validation | Zod 4, via the shared schema builder |

## Running it

This repo builds standalone. The main repository only needs to sit **beside**
this one when refreshing the shared modules — see [Shared
source](#shared-source-the-alias).

```
irshad-workspace/
├── irshad-frontend/   ← the Next.js app; source of truth for src/shared
└── irshad-admin/      ← you are here
```

```bash
cp .env.example .env.local     # then fill in VITE_PB_URL
npm install
npm run dev                    # http://localhost:5174
```

| Script | Does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | `tsc --noEmit` then `vite build` → `dist/` |
| `npm run preview` | Serve the built `dist/` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run sync-shared` | Re-copy the shared modules from `../irshad-frontend` |
| `npm run sync-shared:check` | Fail if `src/shared` has drifted from the frontend |

Sign in with a `moderator` or `admin` account from the `users` collection. A
`user`-role account is refused at the form.

**Deploying:** the output in `dist/` is static, but the router uses real paths
rather than hashes, so the host must rewrite unknown paths to `/index.html`.
Without that rewrite, `/procedures` 404s on a hard refresh.

## Shared source: the alias

`@/` points at `src/shared/` — vendored, committed copies of a handful of
modules whose source of truth is `../irshad-frontend/src`, configured in both
`tsconfig.json` (`paths`) and `vite.config.ts` (`resolve.alias`). This app's
own code is behind `~/`.

The reason for reusing the frontend's prefix rather than picking a fresh one is
that the shared modules import *each other* as `@/...`. Keeping the prefix
means they are copied byte-for-byte, with no import rewriting.

Earlier the alias pointed straight into the neighbour's working tree — no
copies to drift, but the app could not build unless `irshad-frontend` sat
beside it, which ruled out any standalone deploy (Railway's build context is
this repo alone). The copies are the price of a self-contained build; the
sync script keeps that price visible:

- `npm run sync-shared` re-copies the file list from the neighbour.
- `npm run sync-shared:check` diffs and exits non-zero on drift — run it (or
  wire it into CI) after pulling the main repo.

The file list lives in `scripts/sync-shared.mjs`. Adding a shared module means
adding a line there.

The registry remains a **moving target** in the main repo. A change over there
now lands here only when someone runs the sync — which is the point, but it
also means forgetting to sync ships a stale contract. When a new `FieldKind`
appears, `EntityForm` falls through to a plain text input and `buildPayload`
may serialise it wrongly — neither of which fails the build. After syncing,
re-run `npm run build` and grep this app for the new kind.

### Reused as-is

| Module | Why it travels |
|---|---|
| `@/types/pb` | Generated from the live PocketBase schema by `npm run pb:types` in the main repo. Regenerate there; both apps pick it up. |
| `@/lib/admin/registry` | The declarative description of every collection — fields, kinds, translatable flags, relations, file fields, list columns, groups, `adminOnly`. Every screen here is generated from it, so adding a field, or a whole collection, is still a change in the main repo alone. |
| `@/lib/admin/schema` | `buildSchema`, `parseForm` and `checkSingleTarget`. Pure Zod over the registry, so the rules the Next Server Action enforced are the rules this form enforces. |
| `@/components/public/home/icons` | The site's inline SVG icon set (`Icon`, `IconName`, `tagIcon`). Its only import is `cn` from `@/components/ui/primitives`, which is one type-only React import deep — no Next, no server code. |

### Reimplemented, and why

| Here | There | Reason |
|---|---|---|
| `~/lib/i18n.ts` | `@/lib/i18n` | Identical `localized` / `translationStatus`, but the original imports `@/i18n/routing`, which pulls `next-intl` into a client-only bundle for the sake of a locale union `@/types/pb` already has. |
| `~/lib/payload.ts` | `buildPayload` in `@/lib/admin/actions` | `actions.ts` is a `'use server'` module. The file-upload conventions (`field+` to append, `field-` to remove one, `''` to clear) are ported verbatim. |
| `~/lib/pb.ts` | `@/lib/pb/*`, `@/lib/auth` | The originals are `server-only` and cookie-based. Here one browser instance persists to localStorage. `isNotFound` and `fieldErrors` are ported. |
| `~/components/ui.tsx` | `@/components/ui/primitives` | The admin half only, as a plain client module. The portal primitives (`Container`, `Prose`, `EmptyState`) have nothing to do here. |
| Everything in `~/components` and `~/routes` | `@/components/admin`, the `(admin)` routes | Server Components, Server Actions and next-intl throughout. Rewritten for CSR. |

Nothing that transitively imports `next/*` or `server-only` is imported here.

## How it is put together

```
src/
├── main.tsx                 QueryClient, AuthProvider, ContentLocaleProvider, RouterProvider
├── router.tsx               assembles the six routes
├── routes/
│   ├── root.tsx             root route + the 404 screen
│   ├── login.tsx            /login
│   ├── app.tsx              the guard and the sidebar shell
│   ├── dashboard.tsx        /            counts + moderation queues
│   ├── collection-list.tsx  /$collection            search, sort, pagination
│   ├── record-new.tsx       /$collection/new
│   └── record-edit.tsx      /$collection/$id
├── components/              Sidebar, DataTable, ListControls, EntityForm,
│                            RecordEditor, RecordDetails, DeleteButton,
│                            ThemeToggle, ui
└── lib/                     pb, auth, queries, payload, i18n, content-locale,
                             theme
```

Routes are **code-based**, not file-based: one plugin fewer, no generated route
tree in the repository, and there are only six of them. Each route file owns its
own route object so its component can call `Route.useSearch()` without importing
the router and creating a cycle.

### Data

Everything goes through `~/lib/queries.ts`. Keys nest under
`['collection', name]`, so one `invalidateQueries` after a save drops that
collection's lists, its single records and its relation pickers together.

Lists page, sort and filter **server-side** through `getList` — `page`,
`perPage: 25`, `sort` from the column headers (defaulting to the registry's
`defaultSort`), and a filter built from the registry's `searchFields` with the
editor's input escaped. A collection that declares `listFilter` also gets a
relation dropdown beside the search box. The query string carries `q`, `page`,
`sort` and `filter`, so any view is a shareable URL and the back button works.

The two filter parts are parenthesised before being joined with `&&`. That is
not cosmetic: the search part is itself a chain of `||`, and without the
brackets operator precedence would let it swallow the relation term and return
every record. The relation id is validated as exactly 15 alphanumeric
characters — **rejected, not escaped** — both in `validateSearch` and again in
`buildListFilter`, since it reaches the app through the URL bar and no
legitimate value falls outside that shape.

Auto-cancellation is switched off on the SDK. It aborts an in-flight request as
soon as an identical one starts, and TanStack Query legitimately refetches the
same key on focus, invalidation and retry — every one of those would have
surfaced as a thrown abort.

### Authorization

1. **`routes/app.tsx`** — no session goes to `/login`; a session whose role is
   not `admin` or `moderator` gets the same 404 screen an unknown URL gets, so
   the admin surface cannot be mapped by probing it.
2. **`adminOnly` collections** (`users`, `settings`, `provinces`) are hidden
   from a moderator's sidebar *and* 404 on direct navigation.
3. **PocketBase API rules** — the actual enforcement, written assuming a
   hostile client. Everything above is presentation.

There are **no superuser credentials in this app**. Staff authenticate as
themselves with `pb.collection('users').authWithPassword`. The only environment
variable is the PocketBase URL, which is public by definition in a client
bundle.

The token in localStorage is not trusted on its own: on boot `AuthProvider`
calls `authRefresh`, so a revoked token, a deleted account or a role downgraded
since sign-in is caught at the server rather than read back out of a stale
payload. Nothing renders until that answer arrives — otherwise every guarded
route would see `user: null` on the first frame and bounce a signed-in editor to
the login page on each reload.

The guards live in components rather than router `beforeLoad` hooks.
`beforeLoad` reads router context, which lags a React state update by one
render; a sign-out that navigates in the same tick would be checked against the
session it had just cleared.

Two traps in that decision, both hit for real:

- **The redirect must happen in an effect, not in render.** A render-time
  `<Navigate to="/login" search={{ next: href }} />` builds a fresh `search`
  object every render, while `href` changes *as a result of* the navigation it
  triggers. That is a synchronous loop, and it crashes the tab with "Maximum
  update depth exceeded". `routes/app.tsx` fires once from a `useEffect`,
  guarded by a ref.
- **`next` has to trail the current URL.** `AppLayout` is a layout route, so it
  does not remount as the visitor moves between child routes. Capturing `href`
  once at mount would send everyone whose session expires back to whatever page
  they first arrived on. A ref follows the location while a session exists and
  stops the moment it does not.

The login page returns them with `navigate({ href })`, not `navigate({ to })`.
`to` is a route path: a stored location like `/procedures?page=2` would send it
looking for a route of that literal name. `href` is the option that parses a
full location back into path, search and hash.

### Forms

Generated from the registry. Every input is controlled, deliberately: a rejected
save must not throw away the long rich-text description the editor just typed.

- **Translatable fields** render English, Arabic and Kurdish side by side with
  an `empty` marker on each blank one. Content is routinely only partly
  translated and that gap is the thing worth surfacing. Arabic and Kurdish
  inputs carry `dir="rtl"`.
- **Relations** are selects fed by a cached `getFullList` on the target
  collection, labelled by that collection's own title field. Multi-relations are
  a multi-select.
- **JSON fields** (`directorates.working_hours`) are a monospace, always-LTR
  textarea seeded with pretty-printed JSON. The braces belong to JSON rather
  than to the content, so mirroring them for an Arabic value would be wrong.
- **Files** support single and `multiple`. New files on a gallery field are
  *appended* (`field+`), a checkbox beside each existing file removes just that
  one (`field-`), and one at the bottom clears the lot. Images get a thumbnail;
  everything else gets a download link.
- Submission validates through the shared `parseForm` and `checkSingleTarget`
  before anything is sent. On rejection, PocketBase's own per-field messages are
  shown against the fields — and any that belong to a field this form does not
  render are listed in the alert instead of disappearing.

## Design

The admin follows the public site's language: flat surfaces, square corners,
hairline borders, indigo brand, and gold kept for the single highest-emphasis
mark on a dark surface.

### Two layers of colour

`styles.css` holds the site's palette verbatim — the navy-tinted `ink-*` ramp,
`brand-*` on `#1E2A78`, and `gold-100/400/800`. It is CSS, so unlike the
registry there is nothing to import; if the site's palette moves, move these
with it.

On top sits a **semantic layer** — `canvas`, `panel`, `panel-soft`, `line`,
`heading`, `body`, `muted`, `faint`, `accent`, `primary`, the tone pairs, and
the `nav-*` set for the rail. Components name the role (`bg-panel`,
`text-muted`) and never the palette step. That is what makes the dark theme a
single override block rather than a `dark:` variant on every element, and it is
why `text-muted` stays legible in both themes while `text-ink-500` could not.

Two consequences worth knowing before editing:

- **Do not reach for `ink-*` or `brand-*` in a component.** They do not flip.
  The one deliberate exception is `text-ink-950` on the gold brand mark, whose
  background is fixed in both themes.
- **`faint` is for placeholders and disabled states only.** It is the single
  pair below 4.5:1 in light mode, at 3.17:1, and that is intentional.

### Contrast

Every foreground/background pair in use is checked against WCAG 2.2 AA in
**both** themes — 4.5:1 for text, 3:1 for icons and boundaries. The dark theme
is not a tint of the light one: indigo has to lift to `#96a3f2` to stay
readable on navy, and the primary button fill lifts with it, or the button
sinks into the panel it sits on. The numbers were computed rather than eyeballed
before any of the CSS was written.

### Motion

Functional only, all of it under 300ms, and all of it disabled under
`prefers-reduced-motion` — including the skeleton shimmer, which is flattened
to a static fill rather than left looping at 0.01ms.

| Where | What | Why |
|---|---|---|
| Route change | `rise` on the main region, keyed to the pathname | A client-side navigation has no browser-level signal; without this the content swaps silently. Keyed on the path only, so paging or sorting a list does not replay it. |
| Pending lists | Table-shaped skeleton rows | Holds the layout still, which a centred spinner cannot. Column widths are uneven so they read as text, not as a bar chart. |
| Rejected save | `nudge` on the error alert | The alert can land above the part of a long form the editor is looking at. |
| Sort headers | Arrow rotates between states, holding its space | The header row would otherwise shift each time the sort moves. |
| Rows, buttons, nav | 150ms colour transitions | — |

### Icons

From the public site's set at `@/components/public/home/icons` — the same
glyphs, vendored and synced the same way as the registry, so the two apps stay
visually in step. They appear on sidebar group headings, dashboard stat tiles,
empty states, alerts, the boolean column and destructive actions.

Three glyphs are drawn locally in `components/ThemeToggle.tsx`: sun, moon and
display. The shared set is the site's vocabulary — passports, ministries,
procedures — and adding a theme control's icons to it would mean editing the
other project for something only the admin has. They follow the same spec (24
viewBox, `currentColor`, round caps) so they sit level with the shared ones.

### Image columns

A `kind: 'image'` list column renders a file field as a 32px thumbnail, using
the `thumb` size the registry asks for. `alt` is empty by design — the title
column names the record right beside it, so describing the logo again is noise
in a screen reader. Three failure paths all end at a bordered placeholder
rather than a broken-image icon: no file, a record that arrived without its
`collectionId` so no URL can be built, and a filename that 404s because the
file went missing behind PocketBase's back.

Worth knowing: **every seeded logo is an SVG, and PocketBase ignores `thumb`
for SVG** — it serves the original, which at ~500 bytes costs nothing. The
`thumb` parameter starts doing real work the day someone uploads a raster
logo. There is currently no raster image anywhere on the instance, so the
thumbnail pipeline itself is untested there.

### Theme switching

Three states — light, dark, and follow the system — from the control in the
sidebar footer, and on the login screen too, since whoever signs in at night is
the person who most wants the dark theme. "System" is a real third state, not
the absence of a choice: someone whose laptop switches at dusk wants the admin
to switch with it.

The `.dark` class is put on `<html>` by an **inline script in `index.html`**
before first paint, so there is no white flash on a dark-theme reload. That
script is duplicated logic from `lib/theme.tsx` by necessity — a module import
lands after the browser has already painted — so the storage key and the class
name have to stay in step across those two files. "System" is stored as the
*absence* of the key, so the script's fallback and an explicit choice of system
cannot disagree.

## Differences from the Next admin

Additions:

- **Sortable columns.** Any column that maps to a stored field toggles
  ascending/descending. Relation and translation-status columns do not — one
  sorts by an invisible id, the other is computed per row.
- **Per-file removal** on multi-file fields. The Next form could only clear the
  whole gallery.
- **A record-details panel** on the inbox collections. `contact` exposes only
  `status` and `handled_by` as editable fields, so without it a staff member was
  triaging a message they could not read. It lists whatever the record holds
  that the form does not edit.
- **A list-language selector** in the sidebar, remembered in localStorage. The
  chrome is English but the content is not, and an editor working the Kurdish
  backlog should not have to read every row in English to find it.

One divergence that is a **bug fix, and should be ported back**: the Next
`buildPayload` stringifies every value with `String(value)` when a save also
carries a file. A `json` field has been parsed by then, so
`directorates.working_hours` — an array of day entries — goes up as one
appended entry per day, and an object field would go up as `[object Object]`.
`~/lib/payload.ts` re-serialises JSON fields with `JSON.stringify` first. Only a
save that touches a file takes that path, which is why it is easy to miss: edit
the schedule alone and it is fine; edit the schedule *and* replace the logo and
the schedule is destroyed.

Parity gaps, all inherited from the shared registry:

- **Creating a user fails.** PocketBase requires `password` and
  `passwordConfirm` on an auth collection and the registry declares neither. The
  form now surfaces the server's complaint rather than swallowing it, but the
  fix belongs in `registry.ts` (or a create-only field list) in the main repo.
  Editing an existing user's `email` or `verified` may also be refused —
  PocketBase reserves both for superusers.
- **Rich-text fields are plain textareas.** No WYSIWYG, same as before.
- **Navigation is a flat list** with a `parent` picker and `sort_order`. No
  drag-and-drop.
- **Field labels are English only.** Translating them would mean roughly three
  hundred message keys for a staff-facing surface.
- No bulk actions, no audit log, no image cropping.

## Verification

`npm run typecheck`, `npm run lint` and `npm run build` are clean. The build
runs `tsc` first, so a type error fails it.

There are **no automated tests in this repository yet** — no unit tests and no
browser run. The main repo's testing rules (100% coverage on logic modules, then
an end-to-end pass in all three languages) have not been carried over here.
Before this replaces the Next admin in anger it wants at least an end-to-end
sign-in, create, edit, upload and delete against a development PocketBase
instance.

What was checked by hand: the dev server resolves the vendored shared modules
and serves deep links; every collection in the registry answers the exact
`getList` call its list view makes — the `defaultSort` and `expand` strings all
match the live schema; every semantic colour pair clears its WCAG
target in both themes; and the compiled stylesheet really contains the token
overrides and utilities the components ask for, which a missing token would
otherwise hide by rendering as nothing at all.

**Nobody has looked at the redesign in a browser.** Contrast, token generation
and module compilation are all verified mechanically, but layout, the
no-flash script and the animations are not. That is the first thing to do with
it.
