'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { RequireAuth } from '@/components/require-auth';
import { PledgeProgress, StatusBadge, timeAgo, timeLeft, UrgencyBadge } from '@/components/request-bits';
import { Button, Card, FormError } from '@/components/ui';
import { ApiError, formatPhone } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useRequestChanges } from '@/lib/live';
import {
  isOwnRequest,
  type BloodRequest,
  type Contact,
  type DonorBloodRequest,
  type OwnBloodRequest,
} from '@/lib/types';

/** A slow safety net in case the live connection is down. */
const FALLBACK_REFRESH_MS = 60_000;

type AnyRequest = OwnBloodRequest | DonorBloodRequest;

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
  const [request, setRequest] = useState<AnyRequest | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  const load = useCallback(
    () =>
      authFetch<AnyRequest>(`/requests/${id}`)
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

  const live = useRequestChanges((changed) => {
    if (changed === id) load();
  });

  useEffect(() => {
    load();
    const timer = setInterval(load, FALLBACK_REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  /** Runs an action; `key` says which button shows "Saving…". */
  async function act(key: string, path: string, method: 'POST' | 'DELETE') {
    setPending(key);
    setError(null);
    try {
      setRequest(await authFetch<AnyRequest>(path, { method }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
      load();
    } finally {
      setPending(null);
    }
  }

  if (notFound) {
    return (
      <Page live={live}>
        <Card>
          <h1 className="text-lg font-semibold">Request not found</h1>
          <p className="mt-1 text-stone-600">It may have been removed, or it was not sent to you.</p>
        </Card>
      </Page>
    );
  }
  if (!request) {
    return (
      <Page live={live}>{error ? <FormError message={error} /> : <p className="text-stone-500">Loading…</p>}</Page>
    );
  }

  return (
    <Page live={live}>
      <Summary request={request} />
      <FormError message={error} />
      {isOwnRequest(request) ? (
        <RequesterView
          request={request}
          pending={pending}
          onCancel={() => act('cancel', `/requests/${id}/cancel`, 'POST')}
          onDonated={(pledgeId) => act(pledgeId, `/requests/${id}/pledges/${pledgeId}/donated`, 'POST')}
        />
      ) : (
        <DonorView
          request={request}
          pending={pending !== null}
          onPledge={() => act('pledge', `/requests/${id}/pledge`, 'POST')}
          onWithdraw={() => act('pledge', `/requests/${id}/pledge`, 'DELETE')}
        />
      )}
    </Page>
  );
}

function Page({ live, children }: { live: boolean; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-10">
      <div className="flex items-center justify-between">
        <Link href="/dashboard" className="text-sm font-semibold text-red-700 hover:underline">
          ← Dashboard
        </Link>
        <span className="flex items-center gap-1.5 text-xs text-stone-500" title="Updates appear here as they happen">
          <span className={`h-2 w-2 rounded-full ${live ? 'bg-green-600' : 'bg-stone-300'}`} />
          {live ? 'Live' : 'Connecting…'}
        </span>
      </div>
      {children}
    </div>
  );
}

function Summary({ request: r }: { request: BloodRequest }) {
  const open = r.status === 'OPEN' || r.status === 'COVERED';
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
            {open ? ` · closes ${timeLeft(r.expiresAt)}` : ''}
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

function PhoneLink({ contact }: { contact: Contact }) {
  return contact.phone ? (
    <a href={`tel:${contact.phone}`} className="font-semibold text-red-700 hover:underline">
      {formatPhone(contact.phone)}
    </a>
  ) : (
    <span className="text-stone-500">No number shared</span>
  );
}

function RequesterView({
  request: r,
  pending,
  onCancel,
  onDonated,
}: {
  request: OwnBloodRequest;
  pending: string | null;
  onCancel: () => void;
  onDonated: (pledgeId: string) => void;
}) {
  const open = r.status === 'OPEN' || r.status === 'COVERED';
  const canRecord = r.status !== 'CANCELLED';
  return (
    <>
      <Card>
        <h2 className="font-semibold">Donors alerted</h2>
        {r.matchedDonors > 0 ? (
          <p className="mt-1 text-stone-600">
            We alerted <strong>{r.matchedDonors}</strong> eligible {r.matchedDonors === 1 ? 'donor' : 'donors'} within{' '}
            {r.searchRadiusKm} km of the hospital. You see a donor’s name and number once they say they are coming.
          </p>
        ) : (
          <p className="mt-1 text-stone-600">
            No eligible donors with a matching blood group are registered within 25 km yet. Share BloodLink with
            family and friends so more donors can be reached.
          </p>
        )}

        <h3 className="mt-5 text-sm font-semibold text-stone-500">COMING TO DONATE</h3>
        {r.pledges.length === 0 ? (
          <p className="mt-1 text-sm text-stone-500">No one yet. This page updates as soon as someone responds.</p>
        ) : (
          <ul className="mt-2 divide-y divide-stone-100">
            {r.pledges.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-semibold">{p.donor.name}</p>
                  <p className="text-stone-500">
                    {p.distanceKm} km away · <PhoneLink contact={p.donor} />
                  </p>
                </div>
                {p.status === 'DONATED' ? (
                  <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-800">
                    Donated {p.donatedAt ? timeAgo(p.donatedAt) : ''}
                  </span>
                ) : canRecord ? (
                  <Button variant="secondary" onClick={() => onDonated(p.id)} disabled={pending !== null}>
                    {pending === p.id ? 'Saving…' : 'Mark donated'}
                  </Button>
                ) : (
                  <span className="text-stone-500">{timeAgo(p.pledgedAt)}</span>
                )}
              </li>
            ))}
          </ul>
        )}
        {r.pledges.some((p) => p.status === 'GOING') && canRecord ? (
          <p className="mt-2 text-xs text-stone-500">
            Mark a donor as donated once the blood bank has their donation. They then rest for 90 days.
          </p>
        ) : null}
      </Card>

      {r.status === 'FULFILLED' ? (
        <Card>
          <p className="text-green-900">All units are donated. Thank you for using BloodLink, and get well soon to {r.patientName}.</p>
        </Card>
      ) : null}

      {open ? (
        <div>
          <Button variant="secondary" onClick={onCancel} disabled={pending !== null}>
            {pending === 'cancel' ? 'Cancelling…' : 'Cancel request'}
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
  return (
    <Card>
      <p className="text-stone-600">
        The hospital is <strong>{r.distanceKm} km</strong> from you.
      </p>
      {r.myPledge === 'DONATED' ? (
        <p className="mt-3 rounded-lg bg-green-50 p-3 text-green-900">
          Your donation is recorded. Thank you for saving a life! We will not alert you again for 90 days.
        </p>
      ) : r.myPledge === 'GOING' ? (
        <>
          <p className="mt-3 rounded-lg bg-green-50 p-3 text-green-900">
            Thank you! You are on the list. Please go to {r.hospitalName} and ask for the blood bank.
          </p>
          {r.contact ? (
            <div className="mt-4 rounded-lg border border-stone-200 p-3 text-sm">
              <p className="text-stone-500">Contact for this request</p>
              <p className="mt-0.5 font-semibold">{r.contact.name}</p>
              <PhoneLink contact={r.contact} />
            </div>
          ) : null}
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
          <p className="mt-2 text-sm text-stone-500">
            Only tap this if you can reach the hospital soon. Your name and number are then shared with the requester.
          </p>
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
