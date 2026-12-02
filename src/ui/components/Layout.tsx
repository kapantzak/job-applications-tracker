import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
  ArrowLeftIcon,
  BriefcaseIcon,
  FileTextIcon,
  HistoryIcon,
  InboxIcon,
  LayoutDashboardIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SettingsIcon,
  UserIcon,
  UsersIcon,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, matchPath } from 'react-router-dom';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from '@/components/ui/sidebar';
import type { Profile, UpdateStatus } from '../../server/domain/types.js';
import { ApiError, getProfileBySlug, getUpdate, listApplicationProposals, listProposals } from '../api/client.js';
import { profilePath, ProfileShellContext, type ProfileShell } from '../profile-route.js';
import { readSidebarOpen, storeSidebarOpen } from '../sidebar-state.js';
import { HelpMenu } from './HelpMenu.js';
import { LogoMark } from './LogoMark.js';
import { ThemeMenu } from './ThemeMenu.js';
import { UpdateBanner } from './UpdateBanner.js';
import { DemoBanner } from '../demo/DemoBanner.js';
import { IS_DEMO } from '../demo/mode.js';

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType;
  end?: boolean;
  badge?: boolean;
}

// Past the server's first update check (10 s after start), with room for a slow registry answer.
const UPDATE_REREAD_MS = 16_000;

const PROFILES_ITEM: NavItem = { to: '/', label: 'Profiles', icon: UsersIcon, end: true };
const SETTINGS_ITEM: NavItem = { to: '/settings', label: 'Settings', icon: SettingsIcon };

function profileNav(slug: string): NavItem[] {
  return [
    { to: profilePath(slug), label: 'Dashboard', icon: LayoutDashboardIcon, end: true },
    { to: profilePath(slug, '/jobs'), label: 'Jobs', icon: BriefcaseIcon },
    { to: profilePath(slug, '/applications'), label: 'Applications', icon: FileTextIcon },
    { to: profilePath(slug, '/review'), label: 'Review', icon: InboxIcon, badge: true },
    { to: profilePath(slug, '/runs'), label: 'Runs', icon: HistoryIcon },
    { to: profilePath(slug, '/profile'), label: 'Profile', icon: UserIcon },
  ];
}

// The profile slug the URL is inside, if any; /profiles/new is the create form, not a profile.
function currentProfileSlug(pathname: string): string | null {
  if (matchPath({ path: '/profiles/new', end: true }, pathname)) return null;
  const raw = matchPath({ path: '/profiles/:profileSlug/*' }, pathname)?.params.profileSlug;
  if (!raw) return null;
  // Browsers keep non-ASCII slugs percent-encoded in location.pathname.
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

interface LookupFailure {
  slug: string;
  notFound: boolean;
  message: string;
}

function NavMenu({ items, pathname, pending }: { items: NavItem[]; pathname: string; pending: number }) {
  const collapsed = useSidebar().state === 'collapsed';
  return (
    <SidebarMenu>
      {items.map((item) => {
        const count = item.badge && pending > 0 ? pending : 0;
        return (
          <SidebarMenuItem key={item.to}>
            <SidebarMenuButton
              asChild
              isActive={!!matchPath({ path: item.to, end: item.end ?? false }, pathname)}
              tooltip={count ? `${item.label}: ${count} pending` : item.label}
            >
              <NavLink to={item.to} end={item.end}>
                <item.icon />
                {/* Collapsed, the badge is hidden, so the count sits on the icon (decision 9A). */}
                {collapsed && count > 0 && (
                  <span
                    aria-hidden="true"
                    data-slot="collapsed-count"
                    className="absolute top-0.5 right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-destructive px-0.5 text-[10px] leading-none font-medium text-white tabular-nums"
                  >
                    {count}
                  </span>
                )}
                <span>
                  {item.label}
                  {/* The visible count is a sibling badge; repeat it here so the link name carries it. */}
                  {count > 0 && <span className="sr-only">, {count} pending</span>}
                </span>
              </NavLink>
            </SidebarMenuButton>
            {count > 0 && (
              <SidebarMenuBadge
                // Keep white text on red; the sidebar's hover/active text colours would otherwise win.
                className="bg-destructive text-white peer-hover/menu-button:text-white peer-data-[active=true]/menu-button:text-white"
              >
                {count}
              </SidebarMenuBadge>
            )}
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

function SidebarToggle() {
  const { open, toggleSidebar } = useSidebar();
  const label = open ? 'Collapse sidebar' : 'Expand sidebar';
  const Icon = open ? PanelLeftCloseIcon : PanelLeftOpenIcon;
  return (
    <SidebarMenuButton type="button" tooltip={label} onClick={toggleSidebar}>
      <Icon />
      <span>{label}</span>
    </SidebarMenuButton>
  );
}

interface AppSidebarProps {
  slug: string | null;
  profileName: string | null;
  pathname: string;
  pending: number;
  update: UpdateStatus | null;
}

function AppSidebar({ slug, profileName, pathname, pending, update }: AppSidebarProps) {
  const collapsed = useSidebar().state === 'collapsed';
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        {slug ? (
          // Inside a profile the header names it and leads back to all profiles (SOW-0015).
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                size="lg"
                // The large size has no padding as icons, made for a 2rem avatar; this holds a 1rem arrow.
                className="group-data-[collapsible=icon]:p-2!"
                // The tooltip names the profile while collapsed; expanded, the title shows a cut-off name.
                title={collapsed ? undefined : (profileName ?? undefined)}
                tooltip={`Back to profiles: ${profileName ?? 'Profile'}`}
              >
                <Link to="/">
                  <ArrowLeftIcon />
                  <span className="font-semibold">
                    <span className="sr-only">Back to profiles:</span> {profileName ?? 'Profile'}
                  </span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        ) : (
          <div className="flex items-center gap-2 px-2 py-1.5 group-data-[collapsible=icon]:px-0.5">
            <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <LogoMark className="size-5" data-testid="app-logo" />
            </div>
            <span className="font-semibold group-data-[collapsible=icon]:hidden">Job Tracker</span>
          </div>
        )}
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            {slug ? (
              <>
                <nav aria-label="Profile">
                  <NavMenu items={profileNav(slug)} pathname={pathname} pending={pending} />
                </nav>
                <nav aria-label="Main" className="mt-4">
                  <NavMenu items={[SETTINGS_ITEM]} pathname={pathname} pending={0} />
                </nav>
              </>
            ) : (
              <nav aria-label="Main">
                <NavMenu items={[PROFILES_ITEM, SETTINGS_ITEM]} pathname={pathname} pending={0} />
              </nav>
            )}
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <HelpMenu update={update} />
          </SidebarMenuItem>
          <SidebarMenuItem>
            <ThemeMenu />
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarToggle />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

export function Layout() {
  const { pathname } = useLocation();
  const slug = currentProfileSlug(pathname);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [failure, setFailure] = useState<LookupFailure | null>(null);
  const [pending, setPending] = useState(0);
  const [version, setVersion] = useState(0);
  // A profile a page just handed over (rename), tied to the version it was handed over at: no lookup is
  // needed for that slug until something asks for a re-read.
  const adopted = useRef<{ slug: string; version: number } | null>(null);
  const versionRef = useRef(version);
  versionRef.current = version;

  // Resolve the URL slug once per profile (and again after a page reports a change).
  useEffect(() => {
    if (!slug) return;
    if (adopted.current && adopted.current.slug === slug && adopted.current.version === version) return;
    let active = true;
    getProfileBySlug(slug)
      .then((found) => {
        if (!active) return;
        setProfile(found);
        setFailure(null);
      })
      .catch((e: unknown) => {
        if (!active) return;
        const notFound = e instanceof ApiError && e.status === 404;
        // A held profile with this slug is stale (renamed or deleted elsewhere).
        if (notFound) setProfile((held) => (held && held.slug === slug ? null : held));
        setFailure({ slug, notFound, message: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      active = false;
    };
  }, [slug, version]);

  // Derived, so a profile resolved for another slug is never shown as the current one.
  let status: ProfileShell['status'] = 'none';
  if (slug) {
    if (profile && profile.slug === slug) status = 'ready';
    else if (failure && failure.slug === slug) status = failure.notFound ? 'missing' : 'error';
    else status = 'loading';
  }
  const current = status === 'ready' ? profile : null;
  const currentId = current?.id ?? null;

  // Re-read on navigation too, so the badge follows decisions made on the pages.
  useEffect(() => {
    setPending(0);
    if (!currentId) return;
    let active = true;
    // Status changes and new applications (SOW-0045) both wait on the Review page.
    Promise.all([listProposals(currentId), listApplicationProposals(currentId)])
      .then(([proposals, fresh]) => {
        if (active) setPending(proposals.length + fresh.length);
      })
      // The badge is decorative; a failed fetch must not break the shell.
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentId, pathname, version]);

  // The server checks npm itself, first 10 s after it starts, when the browser is usually open already.
  // Read again once that check is due, on window focus and on navigation, so its result shows without a reload.
  const [update, setUpdate] = useState<UpdateStatus | null>(null);
  const [updateTick, setUpdateTick] = useState(0);
  useEffect(() => {
    const reread = () => setUpdateTick((t) => t + 1);
    const timer = window.setTimeout(reread, UPDATE_REREAD_MS);
    window.addEventListener('focus', reread);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', reread);
    };
  }, []);
  useEffect(() => {
    let active = true;
    getUpdate()
      .then((u) => {
        if (active) setUpdate(u);
      })
      // The notice is optional; a failed read must not break the shell.
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname, updateTick]);

  const profileChanged = useCallback((updated?: Profile) => {
    if (updated) {
      adopted.current = { slug: updated.slug, version: versionRef.current };
      setProfile(updated);
    } else {
      setVersion((v) => v + 1);
    }
  }, []);
  const [sidebarOpen, setSidebarOpen] = useState(readSidebarOpen);
  const changeSidebarOpen = useCallback((open: boolean) => {
    setSidebarOpen(open);
    storeSidebarOpen(open);
  }, []);

  const shell = useMemo<ProfileShell>(
    () => ({
      status,
      profile: current,
      error: status === 'error' ? (failure?.message ?? null) : null,
      profileChanged,
    }),
    [status, current, failure, profileChanged],
  );

  return (
    // Expanded or collapsed to icons (SOW-0062), remembered in this browser; never a slide-out panel.
    <SidebarProvider open={sidebarOpen} onOpenChange={changeSidebarOpen}>
      <AppSidebar slug={slug} profileName={current?.name ?? null} pathname={pathname} pending={pending} update={update} />
      {/* A flex item grows to fit its widest child by default; min-w-0 keeps wide content (the
          Journey graph, tables) scrolling inside its own box instead of the whole page (SOW-0052).
          A page that fills the window (`data-fill-page`: Jobs, Applications, Runs) makes the page area its
          own scroll box the window's height, so only its table's rows scroll (SOW-0063, decision 4A); a flex
          item is at least as tall as its content by default, so the column lifts that floor on the way down
          to the table. Other pages keep the window's scroll, which keyboard scrolling from the sidebar
          needs (decision 11A). */}
      <SidebarInset className="min-w-0 has-[[data-fill-page]]:h-svh has-[[data-fill-page]]:overflow-y-auto">
        {IS_DEMO && <DemoBanner />}
        <div className="mx-auto w-full max-w-6xl flex-1 px-8 py-6 has-[[data-fill-page]]:flex has-[[data-fill-page]]:min-h-0 has-[[data-fill-page]]:flex-col">
          <UpdateBanner update={update} />
          <ProfileShellContext.Provider value={shell}>
            <Outlet />
          </ProfileShellContext.Provider>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
