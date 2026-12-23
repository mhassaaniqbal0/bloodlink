'use client';

import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { currentPushState, turnOffPush, turnOnPush, type PushState } from '@/lib/push';
import { Button, Card } from './ui';

/** Lets a user switch on alerts for this browser or phone. */
export function AlertsSwitch({ role }: { role?: string }) {
  const { authFetch } = useAuth();
  const [state, setState] = useState<PushState | null>(null);
  const [serverKey, setServerKey] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    currentPushState().then(setState);
    authFetch<{ publicKey: string | null }>('/push/key')
      .then((r) => setServerKey(r.publicKey))
      .catch(() => setServerKey(null));
  }, [authFetch]);

  // Push is off on the server, or this browser can't do it: say nothing rather than show a dead button.
  if (state === null || serverKey === undefined || serverKey === null) return null;

  const send = (path: string, init: RequestInit) => authFetch(path, init);
  const what =
    role === 'DONOR'
      ? 'Get an alert on this device when someone nearby needs your blood group, even when BloodLink is closed.'
      : 'Get an alert on this device when a donor says they are coming.';

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      setState(state === 'on' ? await turnOffPush(send) : await turnOnPush(serverKey!, send));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change alerts on this device. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">
            Alerts on this device{' '}
            {state === 'on' ? <span className="ml-1 text-sm font-normal text-green-700">On</span> : null}
          </h2>
          <p className="mt-0.5 text-sm text-stone-600">
            {state === 'unsupported'
              ? 'This browser can’t show alerts. On iPhone, add BloodLink to your Home Screen first.'
              : state === 'blocked'
                ? 'Alerts are blocked for this site. Allow notifications in your browser’s site settings, then reload.'
                : what}
          </p>
          {error ? <p className="mt-1 text-sm text-red-700">{error}</p> : null}
        </div>
        {state === 'on' || state === 'off' ? (
          <Button variant={state === 'on' ? 'secondary' : 'primary'} onClick={toggle} disabled={busy}>
            {busy ? 'Saving…' : state === 'on' ? 'Turn off' : 'Turn on alerts'}
          </Button>
        ) : null}
      </div>
    </Card>
  );
}
