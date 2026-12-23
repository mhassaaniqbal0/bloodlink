'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { ButtonLink } from './ui';

export function Header() {
  const { status, user, logOut } = useAuth();
  const router = useRouter();

  return (
    <header className="border-b border-stone-900/10 bg-white">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 text-lg font-medium text-stone-900">
          <svg aria-hidden viewBox="0 0 16 20" className="h-5 w-4 fill-red-700">
            <path d="M8 0C8 0 0 8.5 0 12.5a8 7.5 0 0 0 16 0C16 8.5 8 0 8 0Z" />
          </svg>
          BloodLink
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          {status === 'signed-in' && user ? (
            <>
              <Link href="/dashboard" className="text-stone-700 hover:text-stone-900">
                Dashboard
              </Link>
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
              <ButtonLink href="/signup" variant="secondary">
                Sign up
              </ButtonLink>
            </>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
