'use client';

import { useAuth } from '@/lib/auth';
import { TryDemo } from './demo';
import { ButtonLink } from './ui';

/** The home page buttons. Someone who is signed in doesn't need another account. */
export function HomeActions() {
  const { status } = useAuth();
  if (status === 'signed-in') {
    return (
      <>
        <ButtonLink href="/dashboard">Go to your dashboard</ButtonLink>
        <ButtonLink href="/requests/new" variant="secondary">
          Request blood
        </ButtonLink>
      </>
    );
  }
  return (
    <>
      <ButtonLink href="/signup">Become a donor</ButtonLink>
      <ButtonLink href="/login" variant="secondary">
        Log in
      </ButtonLink>
      <div className="w-full">
        <TryDemo />
      </div>
    </>
  );
}
