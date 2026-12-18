'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';

export function Header() {
  const { status, user, logOut } = useAuth();
  const router = useRouter();

  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-bold text-stone-900">
          <span aria-hidden className="inline-block h-3 w-3 rotate-45 rounded-sm bg-red-700" />
          BloodLink
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          {status === 'signed-in' && user ? (
            <>
              <Link href="/dashboard" className="text-stone-700 hover:text-stone-900">
                Dashboard
              </Link>
              {user.role !== 'DONOR' ? (
                <Link href="/requests/new" className="font-semibold text-red-700 hover:text-red-800">
                  Request blood
                </Link>
              ) : null}
              <span className="hidden text-stone-500 sm:inline">{user.name}</span>
              <button
                className="text-stone-700 hover:text-stone-900"
                onClick={async () => {
                  await logOut();
                  router.push('/');
                }}
              >
                Log out
              </button>
            </>
          ) : status === 'signed-out' ? (
            <>
              <Link href="/login" className="text-stone-700 hover:text-stone-900">
                Log in
              </Link>
              <Link href="/signup" className="rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white hover:bg-red-800">
                Sign up
              </Link>
            </>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
