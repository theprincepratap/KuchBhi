'use client';

import { Logo } from '@kuchbhi/ui';
import { cn } from '@kuchbhi/ui';
import {
  Bookmark,
  Lock,
  ShieldAlert,
  ChevronDown,
  Clapperboard,
  Home,
  LogOut,
  Search,
  Settings,
  Shield,
  Sparkles,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/common/avatar';
import { adultState } from '@/lib/adult';
import { AdultLink } from './adult-link';
import { NotificationsBell } from './notifications-bell';
import { api } from '@/lib/api-client';
import type { Me } from '@/lib/api-types';

export function AppHeader({ me }: { me: Me & { profile: NonNullable<Me['profile']> } }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const kids = me.profile.isKids;
  const adult = adultState(me);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const nav = kids
    ? [
        { href: '/browse', label: 'Home' },
        { href: '/category/kids', label: 'Kids' },
        { href: '/my-list', label: 'My List' },
      ]
    : [
        { href: '/browse', label: 'Home' },
        { href: '/category/movies', label: 'Movies' },
        { href: '/category/web-series', label: 'Series' },
        { href: '/category/anime', label: 'Anime' },
        { href: '/category/cricket', label: 'Cricket' },
        { href: '/my-list', label: 'My List' },
      ];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent
          ? e.key === 'Escape'
          : !menuRef.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  async function signOut() {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.replace('/login');
    router.refresh();
  }

  const tabs = kids
    ? [
        { href: '/browse', label: 'Home', icon: Home },
        { href: '/category/kids', label: 'Kids', icon: Sparkles },
        { href: '/search', label: 'Search', icon: Search },
        { href: '/my-list', label: 'My List', icon: Bookmark },
      ]
    : [
        { href: '/browse', label: 'Home', icon: Home },
        { href: '/category/movies', label: 'Movies', icon: Clapperboard },
        { href: '/category/web-series', label: 'Series', icon: Sparkles },
        { href: '/search', label: 'Search', icon: Search },
        { href: '/my-list', label: 'My List', icon: Bookmark },
      ];

  return (
    <>
      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        {tabs.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={pathname === t.href ? 'page' : undefined}
            className={cn(
              'flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px]',
              pathname === t.href ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            <t.icon className="size-5" aria-hidden />
            {t.label}
          </Link>
        ))}
      </nav>
      <header
        className={cn(
          'fixed inset-x-0 top-0 z-40 transition-colors duration-300',
          scrolled
            ? 'bg-background/95 shadow-lg backdrop-blur'
            : 'bg-gradient-to-b from-black/80 to-transparent',
        )}
      >
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-6 px-4 sm:px-8">
          <Link href="/browse" aria-label="Home" className="shrink-0">
            <Logo className="text-2xl" />
          </Link>
          <nav
            aria-label="Main"
            className="scrollbar-none hidden min-w-0 flex-1 gap-4 overflow-x-auto text-sm md:flex"
          >
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={pathname === n.href ? 'page' : undefined}
                className={cn(
                  'shrink-0 py-1 transition-colors hover:text-foreground',
                  pathname === n.href ? 'font-semibold text-foreground' : 'text-foreground/70',
                )}
              >
                {n.label}
              </Link>
            ))}
            {adult && (
              <AdultLink
                state={adult}
                profileId={me.profile.id}
                className={cn(
                  'flex shrink-0 items-center gap-1 py-1 transition-colors hover:text-foreground',
                  pathname === '/category/adult'
                    ? 'font-semibold text-foreground'
                    : 'text-rose-300',
                )}
              >
                {adult === 'locked' && <Lock className="size-3.5" aria-hidden />}
                18+
                {adult === 'setup' && (
                  <span className="text-[10px] text-muted-foreground">(set up)</span>
                )}
              </AdultLink>
            )}
          </nav>
          <span className="flex-1 md:hidden" aria-hidden />
          {kids && (
            <Link
              href="/profiles"
              className="shrink-0 rounded-full bg-gradient-to-r from-green-500 to-yellow-400 px-3 py-1 text-xs font-bold text-black"
            >
              KIDS · Exit
            </Link>
          )}
          <Link
            href="/search"
            aria-label="Search"
            className="rounded-md p-2 text-foreground/80 hover:text-foreground"
          >
            <Search className="size-5" />
          </Link>
          <NotificationsBell />
          <div ref={menuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-haspopup="menu"
              className="flex items-center gap-2 rounded-md p-1"
            >
              <Avatar
                id={me.profile.avatar}
                className="w-9 rounded-md"
                emojiClassName="text-lg"
                label={me.profile.name}
              />
              <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border bg-card py-1 shadow-2xl"
              >
                <p className="truncate px-4 py-2 text-sm text-muted-foreground">
                  {me.profile.name}
                  {kids && ' · Kids'}
                </p>
                {adult && (
                  <AdultLink
                    state={adult}
                    profileId={me.profile.id}
                    role="menuitem"
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-rose-300 hover:bg-muted [&_svg]:size-4"
                  >
                    <ShieldAlert /> 18+{' '}
                    {adult === 'locked' ? '(locked)' : adult === 'setup' ? '(set up)' : ''}
                  </AdultLink>
                )}
                <MenuLink href="/profiles" icon={<Users />}>
                  Switch profile
                </MenuLink>
                {!kids && (
                  <MenuLink href="/account" icon={<Settings />}>
                    Account
                  </MenuLink>
                )}
                {!kids && me.user.role === 'ADMIN' && (
                  <MenuLink href="/admin" icon={<Shield />}>
                    Admin
                  </MenuLink>
                )}
                {!kids && (
                  <button
                    role="menuitem"
                    type="button"
                    onClick={signOut}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted [&_svg]:size-4"
                  >
                    <LogOut /> Sign out
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>
    </>
  );
}

function MenuLink({
  href,
  icon,
  children,
}: {
  href: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Link
      role="menuitem"
      href={href}
      className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted [&_svg]:size-4"
    >
      {icon}
      {children}
    </Link>
  );
}
