'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api-client';

type Notes = {
  unread: number;
  items: {
    id: string;
    title: string;
    body: string | null;
    link: string | null;
    read: boolean;
    at: string;
  }[];
};

export function NotificationsBell() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const q = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<Notes>('/notifications'),
    refetchInterval: 120_000,
  });

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)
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

  const unread = q.data?.unread ?? 0;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
        aria-expanded={open}
        onClick={async () => {
          setOpen((o) => !o);
          if (unread) {
            await api('/notifications/read', { method: 'POST' }).catch(() => undefined);
            void qc.invalidateQueries({ queryKey: ['notifications'] });
          }
        }}
        className="relative rounded-md p-2 text-foreground/80 hover:text-foreground"
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border bg-card shadow-2xl">
          <p className="border-b px-4 py-2.5 text-sm font-semibold">Notifications</p>
          <ul className="max-h-96 overflow-y-auto">
            {q.data?.items.length ? (
              q.data.items.map((n) => (
                <li key={n.id} className="border-b last:border-0">
                  <Link
                    href={n.link ?? '#'}
                    onClick={() => setOpen(false)}
                    className="block px-4 py-3 hover:bg-muted"
                  >
                    <p className="text-sm font-medium">{n.title}</p>
                    {n.body && <p className="text-xs text-muted-foreground">{n.body}</p>}
                  </Link>
                </li>
              ))
            ) : (
              <li className="px-4 py-6 text-center text-sm text-muted-foreground">Nothing new.</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
