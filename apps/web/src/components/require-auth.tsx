'use client';

import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAuth } from '@/lib/auth';

/** Shows its children only to signed-in users; sends everyone else to the login page. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === 'signed-out') router.replace('/login');
  }, [status, router]);

  if (status !== 'signed-in') {
    return <p className="mx-auto max-w-2xl px-4 py-12 text-stone-500">Loading…</p>;
  }
  return <>{children}</>;
}
