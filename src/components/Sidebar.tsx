import { Link } from '@tanstack/react-router';
import { collectionGroups, collections } from '@/lib/admin/registry';
import type { CollectionGroup } from '@/lib/admin/registry';
import type { ContentLocale } from '@/types/pb';
import type { SessionUser } from '~/lib/auth';
import { isAdmin } from '~/lib/auth';
import { useContentLocale } from '~/lib/content-locale';
import { contentLocales, localeLabels } from '~/lib/i18n';
import ThemeToggle from '~/components/ThemeToggle';
import { cn, Icon, type IconName } from '~/components/ui';
import { ExtraIcon } from '~/components/icons-extra';

/**
 * The navigation rail is navy in both themes, the way the public site's footer
 * and utility strip are. It is the app's one constant surface: the content
 * beside it inverts, the rail does not.
 */

const GROUP_ICONS: Record<CollectionGroup, IconName> = {
  Content: 'doc',
  Directory: 'pin',
  Site: 'globe',
  People: 'users',
  // The inbox is a queue of things asking for attention, which is exactly what
  // this glyph says.
  Inbox: 'alert',
};

const linkBase =
  'group relative flex items-center gap-2 py-1.5 ps-4 pe-2.5 text-sm transition-colors duration-150';
const linkIdle = 'text-nav-muted hover:bg-nav-soft/60 hover:text-nav-text';
const linkActive = 'bg-nav-soft font-semibold text-nav-text';

/** The gold bar is the only gold in the chrome — it marks exactly one item. */
function ActiveBar() {
  return (
    <span aria-hidden="true" className="absolute inset-y-0 start-0 w-[3px] bg-gold-400" />
  );
}

export default function Sidebar({
  user,
  onSignOut,
  open,
  onClose,
}: {
  user: SessionUser;
  onSignOut: () => void;
  /** Below `lg` the rail is a drawer; these two say whether it is out. */
  open: boolean;
  onClose: () => void;
}) {
  const admin = isAdmin(user);
  const { locale, setLocale } = useContentLocale();

  // Sections this role cannot open are hidden. Presentation only — the
  // PocketBase API rules are what actually stop a moderator writing to them.
  const visible = collections.filter((c) => !c.adminOnly || admin);

  return (
    <aside
      className={cn(
        'fixed inset-y-0 start-0 z-40 flex w-60 shrink-0 flex-col border-e border-nav-line bg-nav',
        'transition-transform duration-200 lg:static lg:translate-x-0',
        open ? 'translate-x-0' : '-translate-x-full',
      )}
    >
      <div className="flex items-center justify-between border-b border-nav-line px-4 py-4">
        <Link to="/" className="flex items-center gap-2.5">
          {/* The brand mark, as the site uses it — the Arabic initial as a
              solid block. Decorative: the wordmark beside it carries the name. */}
          <span
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center bg-gold-400 text-lg leading-none font-extrabold text-ink-950"
          >
            إ
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-extrabold tracking-tight text-nav-text">
              Irshad admin
            </span>
            <span className="mt-0.5 block text-xs text-nav-muted">
              {admin ? 'Administrator' : 'Moderator'}
            </span>
          </span>
        </Link>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close menu"
          className="p-1 text-nav-muted transition-colors duration-150 hover:text-nav-text lg:hidden"
        >
          <ExtraIcon name="close" className="size-5" strokeWidth={2} />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-3" aria-label="Sections">
        <Link
          to="/"
          activeOptions={{ exact: true }}
          className={cn(linkBase, linkIdle)}
          activeProps={{ className: cn(linkBase, linkActive) }}
        >
          {({ isActive }) => (
            <>
              {isActive ? <ActiveBar /> : null}
              <Icon name="home" className="size-4" />
              Dashboard
            </>
          )}
        </Link>

        {collectionGroups.map((group) => {
          const items = visible.filter((c) => c.group === group);
          if (!items.length) return null;
          return (
            <div key={group} className="mt-5">
              <h2 className="flex items-center gap-2 px-4 pb-1.5 text-[11px] font-bold tracking-[0.14em] text-nav-muted/80 uppercase">
                <Icon name={GROUP_ICONS[group]} className="size-3.5" />
                {group}
              </h2>
              <ul>
                {items.map((c) => (
                  <li key={c.name}>
                    <Link
                      to="/$collection"
                      params={{ collection: c.name }}
                      className={cn(linkBase, linkIdle)}
                      activeProps={{ className: cn(linkBase, linkActive) }}
                    >
                      {({ isActive }) => (
                        <>
                          {isActive ? <ActiveBar /> : null}
                          <span className="truncate">{c.labelPlural}</span>
                        </>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-nav-line px-4 py-3">
        <ThemeToggle />

        <label
          htmlFor="content-locale"
          className="mt-3 mb-1 block text-[11px] font-bold tracking-[0.14em] text-nav-muted/80 uppercase"
        >
          List language
        </label>
        <select
          id="content-locale"
          value={locale}
          onChange={(event) => setLocale(event.target.value as ContentLocale)}
          className="block w-full border border-nav-line bg-nav-soft px-2 py-1.5 text-sm text-nav-text transition-colors duration-150 focus:border-gold-400 focus:outline-none"
        >
          {contentLocales.map((option) => (
            // The popup is drawn by the OS, which does not inherit the rail's
            // navy — name the panel colours so the list stays legible.
            <option key={option} value={option} className="bg-panel text-body">
              {localeLabels[option]}
            </option>
          ))}
        </select>

        <p className="mt-3 truncate text-sm font-semibold text-nav-text">{user.full_name}</p>
        <p className="truncate text-xs text-nav-muted">{user.email}</p>
        <button
          type="button"
          onClick={onSignOut}
          className="mt-2 flex w-full items-center justify-center gap-2 border border-nav-line px-3 py-1.5 text-sm font-semibold text-nav-muted transition-colors duration-150 hover:border-nav-muted hover:text-nav-text"
        >
          Sign out
        </button>
      </div>
    </aside>
  );
}
