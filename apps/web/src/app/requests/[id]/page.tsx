'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { RequireAuth } from '@/components/require-auth';
import { PledgeProgress, StatusBadge, timeAgo, timeLeft, UrgencyBadge } from '@/components/request-bits';
import { Button, Card, FormError } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { isOwnRequest, type BloodRequest, type DonorBloodRequest, type OwnBloodRequest } from '@/lib/types';

/** Until live updates arrive (Socket.io, next step), the page checks for new pledges this often. */
const REFRESH_MS = 20_000;

export default function RequestPage() {
  return (
    <RequireAuth>
      <RequestDetails />
    </RequireAuth>
  );
}

function RequestDetails() {
  const { id } = useParams<{ id: string }>();
  const { authFetch } = useAuth();
  const [request, setRequest] = useState<OwnBloodRequest | DonorBloodRequest | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const load = useCallback(
    () =>
      authFetch<OwnBloodRequest | DonorBloodRequest>(`/requests/${id}`)
        .then((r) => {
          setRequest(r);
          setError(null);
        })
        .catch((err) => {
          if (err instanceof ApiError && (err.status === 404 || err.status === 400)) setNotFound(true);
          else setError(err instanceof ApiError ? err.message : 'Could not load the request.');
        }),
    [authFetch, id],
  );

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function act(path: string, method: 'POST' | 'DELETE') {
    setPending(true);
    setError(null);
    try {
      setRequest(await authFetch<OwnBloodRequest | DonorBloodRequest>(path, { method }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
      load();
    } finally {
      setPending(false);
    }
  }

  if (notFound) {
    return (
      <Page>
        <Card>
          <h1 className="text-lg font-semibold">Request not found</h1>
          <p className="mt-1 text-stone-600">It may have been removed, or it was not sent to you.</p>
        </Card>
      </Page>
    );
  }
  if (!request) {
    return (
      <Page>
        {error ? <FormError message={error} /> : <p className="text-stone-500">Loading…</p>}
      </Page>
    );
  }

  return (
    <Page>
      <Summary request={request} />
      <FormError message={error} />
      {isOwnRequest(request) ? (
        <RequesterView request={request} pending={pending} onCancel={() => act(`/requests/${id}/cancel`, 'POST')} />
      ) : (
        <DonorView
          request={request}
          pending={pending}
          onPledge={() => act(`/requests/${id}/pledge`, 'POST')}
          onWithdraw={() => act(`/requests/${id}/pledge`, 'DELETE')}
        />
      )}
    </Page>
  );
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-10">
      <Link href="/dashboard" className="text-sm font-semibold text-red-700 hover:underline">
        ← Dashboard
      </Link>
      {children}
    </div>
  );
}

function Summary({ request: r }: { request: BloodRequest }) {
  const live = r.status === 'OPEN' || r.status === 'COVERED';
  return (
    <Card>
      <div className="flex items-start gap-5">
        <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-xl bg-red-50">
          <span className="text-3xl font-bold text-red-700">{r.bloodGroup}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={r.status} />
            <UrgencyBadge urgency={r.urgency} />
          </div>
          <h1 className="mt-2 text-xl font-bold">
            {r.unitsNeeded} {r.unitsNeeded === 1 ? 'unit' : 'units'} for {r.patientName}
          </h1>
          <p className="text-stone-600">
            {r.hospitalName}, {r.city}
          </p>
          <p className="mt-1 text-sm text-stone-500">
            Posted {timeAgo(r.createdAt)}
            {live ? ` · closes ${timeLeft(r.expiresAt)}` : ''}
          </p>
        </div>
      </div>
      {r.note ? <p className="mt-4 rounded-lg bg-stone-50 p-3 text-sm text-stone-700">{r.note}</p> : null}
      <div className="mt-5">
        <PledgeProgress pledged={r.unitsPledged} needed={r.unitsNeeded} />
      </div>
    </Card>
  );
}

function RequesterView({
  request: r,
  pending,
  onCancel,
}: {
  request: OwnBloodRequest;
  pending: boolean;
  onCancel: () => void;
}) {
  const live = r.status === 'OPEN' || r.status === 'COVERED';
  return (
    <>
      <Card>
        <h2 className="font-semibold">Donors alerted</h2>
        {r.matchedDonors > 0 ? (
          <p className="mt-1 text-stone-600">
            We alerted <strong>{r.matchedDonors}</strong> eligible {r.matchedDonors === 1 ? 'donor' : 'donors'} within{' '}
            {r.searchRadiusKm} km of the hospital. Their names and numbers stay private.
          </p>
        ) : (
          <p className="mt-1 text-stone-600">
            No eligible donors with a matching blood group are registered within 25 km yet. Share BloodLink with
            family and friends so more donors can be reached.
          </p>
        )}

        <h3 className="mt-5 text-sm font-semibold text-stone-500">ON THE WAY</h3>
        {r.pledges.length === 0 ? (
          <p className="mt-1 text-sm text-stone-500">No one yet. This page updates by itself.</p>
        ) : (
          <ul className="mt-2 divide-y divide-stone-100">
            {r.pledges.map((p, i) => (
              <li key={i} className="flex justify-between py-2 text-sm">
                <span className="font-medium">Donor, {p.distanceKm} km away</span>
                <span className="text-stone-500">{timeAgo(p.pledgedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {live ? (
        <div>
          <Button variant="secondary" onClick={onCancel} disabled={pending}>
            {pending ? 'Cancelling…' : 'Cancel request'}
          </Button>
          <p className="mt-2 text-sm text-stone-500">Cancel if the patient no longer needs blood, so donors stop coming.</p>
        </div>
      ) : null}
    </>
  );
}

function DonorView({
  request: r,
  pending,
  onPledge,
  onWithdraw,
}: {
  request: DonorBloodRequest;
  pending: boolean;
  onPledge: () => void;
  onWithdraw: () => void;
}) {
  const going = r.myPledge === 'GOING';
  return (
    <Card>
      <p className="text-stone-600">
        The hospital is <strong>{r.distanceKm} km</strong> from you.
      </p>
      {going ? (
        <>
          <p className="mt-3 rounded-lg bg-green-50 p-3 text-green-900">
            Thank you! You are on the list. Please go to {r.hospitalName} and ask for the blood bank.
          </p>
          <div className="mt-4">
            <Button variant="secondary" onClick={onWithdraw} disabled={pending}>
              {pending ? 'Saving…' : 'I can’t make it'}
            </Button>
          </div>
        </>
      ) : r.status === 'OPEN' ? (
        <div className="mt-4">
          <Button onClick={onPledge} disabled={pending}>
            {pending ? 'Saving…' : 'I’m going'}
          </Button>
          <p className="mt-2 text-sm text-stone-500">Only tap this if you can reach the hospital soon.</p>
        </div>
      ) : r.status === 'COVERED' ? (
        <p className="mt-3 rounded-lg bg-stone-50 p-3 text-stone-700">
          Enough donors are already on their way. Thank you for being ready to help!
        </p>
      ) : (
        <p className="mt-3 rounded-lg bg-stone-50 p-3 text-stone-700">This request is no longer open.</p>
      )}
    </Card>
  );
}
