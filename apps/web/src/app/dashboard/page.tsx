'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AlertsSwitch } from '@/components/alerts-switch';
import { BloodLabel } from '@/components/blood-label';
import { Button, ButtonLink, Card, FormError, textLink } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useRequestChanges } from '@/lib/live';
import { isLive, PledgeProgress, RequestState, timeAgo, timeLeft } from '@/components/request-bits';
import type { BloodRequest, DonorBloodRequest, DonorProfile } from '@/lib/types';

export default function DashboardPage() {
  return (
    <RequireAuth>
      <Dashboard />
    </RequireAuth>
  );
}

function Dashboard() {
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-3xl font-medium">Dashboard</h1>
      {user?.role === 'DONOR' ? <DonorPanel /> : <RequesterPanel />}
    </div>
  );
}

/** Your own settings on the left, requests on the right. On a phone they stack in that order. */
function Columns({ side, children }: { side: ReactNode; children: ReactNode }) {
  return (
    <div className="mt-8 grid items-start gap-8 lg:grid-cols-[340px_1fr]">
      <div className="flex min-w-0 flex-col gap-4">{side}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function eligibilityText(p: DonorProfile): { title: string; body: string; ok: boolean } {
  const e = p.eligibility;
  if (e.eligible) return { ok: true, title: 'You can donate', body: 'You will be alerted about matching requests nearby.' };
  switch (e.reason) {
    case 'unavailable':
      return { ok: false, title: 'Alerts paused', body: 'Turn alerts back on when you are ready to donate.' };
    case 'donated-recently':
      return {
        ok: false,
        title: `You can donate again on ${formatDate(e.eligibleFrom!)}`,
        body: 'Donors need 90 days between donations. We will not alert you until then.',
      };
    case 'too-young':
      return { ok: false, title: 'Not eligible yet', body: 'Donors must be at least 18.' };
    default:
      return { ok: false, title: 'Not eligible', body: 'Donors must be 60 or younger.' };
  }
}

function DonorPanel() {
  const { authFetch } = useAuth();
  const [profile, setProfile] = useState<DonorProfile | null>(null);
  const [state, setState] = useState<'loading' | 'missing' | 'ready'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    authFetch<DonorProfile>('/donors/me')
      .then((p) => {
        setProfile(p);
        setState('ready');
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) setState('missing');
        else setError(err instanceof ApiError ? err.message : 'Could not load your profile.');
      });
  }, [authFetch]);

  async function toggle() {
    if (!profile) return;
    setToggling(true);
    try {
      const next = await authFetch<DonorProfile>('/donors/me/availability', {
        method: 'PATCH',
        body: JSON.stringify({ available: !profile.available }),
      });
      setProfile(next);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update availability.');
    } finally {
      setToggling(false);
    }
  }

  if (error) return <div className="mt-8"><FormError message={error} /></div>;
  if (state === 'loading') return <p className="mt-8 text-stone-500">Loading your profile…</p>;
  if (state === 'missing' || !profile) {
    return (
      <div className="mt-8 flex max-w-2xl flex-col gap-4">
        <AlertsSwitch role="DONOR" />
        <Card>
          <h2 className="text-lg font-medium">Finish setting up</h2>
          <p className="mt-1 text-stone-600">
            Add your blood group and location so we can alert you when someone nearby needs you.
          </p>
          <div className="mt-4">
            <ButtonLink href="/onboarding">Set up donor profile</ButtonLink>
          </div>
        </Card>
      </div>
    );
  }

  const status = eligibilityText(profile);
  const facts = [
    ['City', profile.city],
    ['Alert radius', `${profile.notifyRadiusKm} km`],
    ['Last donation', profile.lastDonationAt ? formatDate(profile.lastDonationAt) : 'Never'],
    ['Date of birth', formatDate(profile.dateOfBirth)],
  ];
  return (
    <Columns
      side={
        <>
          <AlertsSwitch role="DONOR" />
          <Card>
            <div className="flex items-start gap-4">
              <BloodLabel group={profile.bloodGroup} size="lg" />
              <div className="min-w-0">
                <h2 className="font-medium">
                  <span
                    aria-hidden
                    className={`mr-2 inline-block h-2 w-2 rounded-full align-middle ${status.ok ? 'bg-green-600' : 'bg-amber-500'}`}
                  />
                  {status.title}
                </h2>
                <p className="mt-1 text-sm text-stone-600">{status.body}</p>
              </div>
            </div>
            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-stone-900/10 pt-6 text-sm tabular-nums">
              {facts.map(([name, value]) => (
                <div key={name}>
                  <dt className="text-stone-500">{name}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-6 flex items-center gap-4">
              <Button variant="secondary" onClick={toggle} disabled={toggling}>
                {toggling ? 'Saving…' : profile.available ? 'Pause alerts' : 'Turn alerts back on'}
              </Button>
              <Link href="/onboarding" className={`text-sm ${textLink}`}>
                Edit profile
              </Link>
            </div>
          </Card>
        </>
      }
    >
      <NearbyRequests />
    </Columns>
  );
}

/** Requests this donor was alerted for, most urgent first. */
function NearbyRequests() {
  const { authFetch } = useAuth();
  const [requests, setRequests] = useState<DonorBloodRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    authFetch<DonorBloodRequest[]>('/requests/nearby')
      .then(setRequests)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load requests.'));
  }, [authFetch]);

  useEffect(load, [load]);
  // New alerts and pledge counts appear without a reload.
  useRequestChanges(load);

  return (
    <section>
      <h2 className="text-lg font-medium">Requests near you</h2>
      {error ? <FormError message={error} /> : null}
      {requests === null && !error ? <p className="mt-2 text-stone-500">Loading…</p> : null}
      {requests?.length === 0 ? (
        <Card className="mt-4">
          <p className="text-stone-600">No one near you needs your blood group right now. We will alert you when they do.</p>
        </Card>
      ) : null}
      <ul className="mt-4 flex flex-col gap-2">
        {requests?.map((r) => (
          <li key={r.id}>
            <RequestCard request={r} detail={`${r.distanceKm} km away${r.myPledge === 'GOING' ? ' · you are going' : ''}`} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function RequestCard({ request: r, detail }: { request: BloodRequest; detail: string }) {
  return (
    <Link
      href={`/requests/${r.id}`}
      className="block rounded-xl border border-stone-900/10 bg-white p-4 transition-colors hover:border-stone-400"
    >
      <div className="flex items-start gap-4">
        <BloodLabel group={r.bloodGroup} />
        <div className="min-w-0 flex-1">
          <RequestState status={r.status} urgency={r.urgency} />
          <p className="mt-2 font-medium">
            {r.hospitalName}, {r.city}
          </p>
          <p className="text-sm text-stone-500">
            {detail} · posted {timeAgo(r.createdAt)}
            {isLive(r.status) ? ` · closes ${timeLeft(r.expiresAt)}` : ''}
          </p>
          <div className="mt-4">
            <PledgeProgress status={r.status} pledged={r.unitsPledged} needed={r.unitsNeeded} />
          </div>
        </div>
      </div>
    </Link>
  );
}

function RequesterPanel() {
  const { authFetch } = useAuth();
  const [requests, setRequests] = useState<BloodRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    authFetch<BloodRequest[]>('/requests/mine')
      .then(setRequests)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load your requests.'));
  }, [authFetch]);

  useEffect(load, [load]);
  useRequestChanges(load);

  return (
    <Columns
      side={
        <>
          <AlertsSwitch role="REQUESTER" />
          <Card>
            <h2 className="text-lg font-medium">Need blood for a patient?</h2>
            <p className="mt-1 text-stone-600">We alert eligible donors near the hospital as soon as you post.</p>
            <div className="mt-4">
              <ButtonLink href="/requests/new">Request blood</ButtonLink>
            </div>
          </Card>
        </>
      }
    >
      <section>
        <h2 className="text-lg font-medium">Your requests</h2>
        {error ? <FormError message={error} /> : null}
        {requests === null && !error ? <p className="mt-2 text-stone-500">Loading…</p> : null}
        {requests?.length === 0 ? <p className="mt-2 text-stone-500">You have not posted any requests yet.</p> : null}
        <ul className="mt-4 flex flex-col gap-2">
          {requests?.map((r) => (
            <li key={r.id}>
              <RequestCard request={r} detail={`For ${r.patientName}`} />
            </li>
          ))}
        </ul>
      </section>
    </Columns>
  );
}
