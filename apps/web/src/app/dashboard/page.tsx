'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertsSwitch } from '@/components/alerts-switch';
import { Button, Card, FormError } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useRequestChanges } from '@/lib/live';
import { PledgeProgress, StatusBadge, timeAgo, timeLeft, UrgencyBadge } from '@/components/request-bits';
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
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold">Assalam-o-Alaikum, {user?.name.split(' ')[0]}</h1>
      <AlertsSwitch role={user?.role} />
      {user?.role === 'DONOR' ? <DonorPanel /> : <RequesterPanel />}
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

  if (error) return <div className="mt-6"><FormError message={error} /></div>;
  if (state === 'loading') return <p className="mt-6 text-stone-500">Loading your profile…</p>;
  if (state === 'missing' || !profile) {
    return (
      <Card className="mt-6">
        <h2 className="text-lg font-semibold">Finish setting up</h2>
        <p className="mt-1 text-stone-600">Add your blood group and location so we can alert you when someone nearby needs you.</p>
        <Link href="/onboarding" className="mt-4 inline-block rounded-lg bg-red-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-800">
          Set up donor profile
        </Link>
      </Card>
    );
  }

  const status = eligibilityText(profile);
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-[auto_1fr]">
      <Card className="flex flex-col items-center justify-center px-10">
        <span className="text-sm text-stone-500">Blood group</span>
        <span className="text-5xl font-bold text-red-700">{profile.bloodGroup}</span>
      </Card>

      <Card>
        <div className="flex items-start gap-3">
          <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${status.ok ? 'bg-green-600' : 'bg-amber-500'}`} />
          <div>
            <h2 className="font-semibold">{status.title}</h2>
            <p className="mt-0.5 text-sm text-stone-600">{status.body}</p>
          </div>
        </div>
        <div className="mt-4">
          <Button variant="secondary" onClick={toggle} disabled={toggling}>
            {toggling ? 'Saving…' : profile.available ? 'Pause alerts' : 'Turn alerts back on'}
          </Button>
        </div>
      </Card>

      <Card className="sm:col-span-2">
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-stone-500">City</dt>
            <dd className="font-medium">{profile.city}</dd>
          </div>
          <div>
            <dt className="text-stone-500">Alert radius</dt>
            <dd className="font-medium">{profile.notifyRadiusKm} km</dd>
          </div>
          <div>
            <dt className="text-stone-500">Last donation</dt>
            <dd className="font-medium">{profile.lastDonationAt ? formatDate(profile.lastDonationAt) : 'Never'}</dd>
          </div>
          <div>
            <dt className="text-stone-500">Date of birth</dt>
            <dd className="font-medium">{formatDate(profile.dateOfBirth)}</dd>
          </div>
        </dl>
        <Link href="/onboarding" className="mt-4 inline-block text-sm font-semibold text-red-700 hover:underline">
          Edit profile
        </Link>
      </Card>

      <div className="sm:col-span-2">
        <NearbyRequests />
      </div>
    </div>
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
      <h2 className="mt-4 text-lg font-semibold">Requests near you</h2>
      {error ? <FormError message={error} /> : null}
      {requests === null && !error ? <p className="mt-2 text-stone-500">Loading…</p> : null}
      {requests?.length === 0 ? (
        <Card className="mt-2">
          <p className="text-stone-600">No one near you needs your blood group right now. We will alert you when they do.</p>
        </Card>
      ) : null}
      <ul className="mt-2 flex flex-col gap-3">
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
  const live = r.status === 'OPEN' || r.status === 'COVERED';
  return (
    <Link href={`/requests/${r.id}`} className="block rounded-xl border border-stone-200 bg-white p-4 hover:border-red-700">
      <div className="flex items-start gap-4">
        <span className="w-12 shrink-0 text-2xl font-bold text-red-700">{r.bloodGroup}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={r.status} />
            <UrgencyBadge urgency={r.urgency} />
          </div>
          <p className="mt-1.5 font-semibold">
            {r.hospitalName}, {r.city}
          </p>
          <p className="text-sm text-stone-500">
            {detail} · posted {timeAgo(r.createdAt)}
            {live ? ` · closes ${timeLeft(r.expiresAt)}` : ''}
          </p>
          <div className="mt-3">
            <PledgeProgress pledged={r.unitsPledged} needed={r.unitsNeeded} />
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
    <div className="mt-6 flex flex-col gap-4">
      <Card className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Need blood for a patient?</h2>
          <p className="text-stone-600">We alert eligible donors near the hospital in seconds.</p>
        </div>
        <Link
          href="/requests/new"
          className="shrink-0 rounded-lg bg-red-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-800"
        >
          Request blood
        </Link>
      </Card>

      <section>
        <h2 className="text-lg font-semibold">Your requests</h2>
        {error ? <FormError message={error} /> : null}
        {requests === null && !error ? <p className="mt-2 text-stone-500">Loading…</p> : null}
        {requests?.length === 0 ? <p className="mt-2 text-stone-500">You have not posted any requests yet.</p> : null}
        <ul className="mt-2 flex flex-col gap-3">
          {requests?.map((r) => (
            <li key={r.id}>
              <RequestCard request={r} detail={`For ${r.patientName}`} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
