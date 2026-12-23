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

const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

/** One dashboard for everyone: your donor profile, requests near you, and requests you posted. */
function Dashboard() {
  const { user, authFetch } = useAuth();
  const isHospital = user?.role === 'HOSPITAL';
  // undefined while loading; a null profile means they are not a donor (yet).
  const [profile, setProfile] = useState<DonorProfile | null | undefined>(isHospital ? null : undefined);
  const [nearby, setNearby] = useState<DonorBloodRequest[] | undefined>(isHospital ? [] : undefined);
  const [mine, setMine] = useState<BloodRequest[]>();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isHospital) return;
    authFetch<DonorProfile>('/donors/me')
      .then(setProfile)
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) setProfile(null);
        else setError(message(err, 'Could not load your profile.'));
      });
  }, [authFetch, isHospital]);

  const loadRequests = useCallback(() => {
    const failed = (err: unknown) => setError(message(err, 'Could not load requests.'));
    authFetch<BloodRequest[]>('/requests/mine').then(setMine).catch(failed);
    if (!isHospital) authFetch<DonorBloodRequest[]>('/requests/nearby').then(setNearby).catch(failed);
  }, [authFetch, isHospital]);

  useEffect(loadRequests, [loadRequests]);
  // New alerts and pledge counts appear without a reload.
  useRequestChanges(loadRequests);

  const loaded = profile !== undefined && nearby !== undefined && mine !== undefined;
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-medium">Dashboard</h1>
        <ButtonLink href="/requests/new">Request blood</ButtonLink>
      </div>
      {error ? (
        <div className="mt-8">
          <FormError message={error} />
        </div>
      ) : null}
      {!loaded && !error ? <p className="mt-8 text-stone-500">Loading…</p> : null}
      {loaded ? (
        <Columns
          side={
            <>
              {profile ? <DonorCard profile={profile} onChange={setProfile} /> : null}
              {!profile && !isHospital ? <BecomeDonorCard signedUpToDonate={user?.role === 'DONOR'} /> : null}
              <AlertsSwitch donor={!!profile} />
            </>
          }
        >
          <RequestLists nearby={profile ? nearby : null} mine={mine} />
        </Columns>
      ) : null}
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

function BecomeDonorCard({ signedUpToDonate }: { signedUpToDonate: boolean }) {
  return (
    <Card>
      <h2 className="text-lg font-medium">{signedUpToDonate ? 'Finish setting up' : 'Become a donor'}</h2>
      <p className="mt-1 text-stone-600">
        Add your blood group and location so we can alert you when someone nearby needs you.
      </p>
      <div className="mt-4">
        <ButtonLink href="/onboarding" variant={signedUpToDonate ? 'primary' : 'secondary'}>
          Set up donor profile
        </ButtonLink>
      </div>
    </Card>
  );
}

function DonorCard({ profile, onChange }: { profile: DonorProfile; onChange: (p: DonorProfile) => void }) {
  const { authFetch } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);

  async function toggle() {
    setToggling(true);
    setError(null);
    try {
      onChange(
        await authFetch<DonorProfile>('/donors/me/availability', {
          method: 'PATCH',
          body: JSON.stringify({ available: !profile.available }),
        }),
      );
    } catch (err) {
      setError(message(err, 'Could not update availability.'));
    } finally {
      setToggling(false);
    }
  }

  const status = eligibilityText(profile);
  const facts = [
    ['City', profile.city],
    ['Alert radius', `${profile.notifyRadiusKm} km`],
    ['Last donation', profile.lastDonationAt ? formatDate(profile.lastDonationAt) : 'Never'],
    ['Date of birth', formatDate(profile.dateOfBirth)],
  ];
  return (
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
      {error ? (
        <div className="mt-4">
          <FormError message={error} />
        </div>
      ) : null}
    </Card>
  );
}

/** `nearby` is null for people who are not donors. */
function RequestLists({ nearby, mine }: { nearby: DonorBloodRequest[] | null; mine: BloodRequest[] }) {
  const nearbyList = nearby ? (
    <RequestList
      key="nearby"
      title="Requests near you"
      empty="No one near you needs your blood group right now. We will alert you when they do."
    >
      {nearby.map((r) => (
        <RequestCard
          key={r.id}
          request={r}
          detail={`${r.distanceKm} km away${r.myPledge === 'GOING' ? ' · you are going' : ''}`}
        />
      ))}
    </RequestList>
  ) : null;
  const ownList = (
    <RequestList key="mine" title="Your requests" empty="You have not posted any requests yet.">
      {mine.map((r) => (
        <RequestCard key={r.id} request={r} detail={`For ${r.patientName}`} />
      ))}
    </RequestList>
  );
  // If you need blood right now, that comes first.
  const ownFirst = mine.some((r) => isLive(r.status));
  return <div className="flex flex-col gap-10">{ownFirst ? [ownList, nearbyList] : [nearbyList, ownList]}</div>;
}

function RequestList({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <section>
      <h2 className="text-lg font-medium">{title}</h2>
      {children.length === 0 ? (
        <Card className="mt-4">
          <p className="text-stone-600">{empty}</p>
        </Card>
      ) : (
        <div className="mt-4 flex flex-col gap-2">{children}</div>
      )}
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
