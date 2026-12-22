'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { BloodGroupPicker, ChoiceButtons } from '@/components/choices';
import type { LatLng } from '@/components/location-picker';
import { RequireAuth } from '@/components/require-auth';
import { URGENCY_LABEL } from '@/components/request-bits';
import { Button, Card, Field, FormError, Input, Select } from '@/components/ui';
import { ApiError, formatPhone } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CITIES } from '@/lib/constants';
import type { OwnBloodRequest, Urgency } from '@/lib/types';

const LocationPicker = dynamic(() => import('@/components/location-picker'), {
  ssr: false,
  loading: () => <div className="h-80 w-full animate-pulse rounded-xl bg-stone-200" />,
});

const URGENCIES: Urgency[] = ['CRITICAL', 'URGENT', 'NORMAL'];
const DURATIONS = [6, 12, 24, 48];

export default function NewRequestPage() {
  return (
    <RequireAuth>
      <NewRequestForm />
    </RequireAuth>
  );
}

function NewRequestForm() {
  const { user, authFetch } = useAuth();
  const router = useRouter();
  const [patientName, setPatientName] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [unitsNeeded, setUnitsNeeded] = useState(1);
  const [hospitalName, setHospitalName] = useState('');
  const [city, setCity] = useState('Islamabad');
  const [contactPhone, setContactPhone] = useState(user?.phone ? formatPhone(user.phone) : '');
  const [location, setLocation] = useState<LatLng | null>(null);
  const [urgency, setUrgency] = useState<Urgency>('URGENT');
  const [expiresInHours, setExpiresInHours] = useState(24);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  if (user?.role === 'DONOR') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Card>
          <p>Blood requests are posted from a requester account. Donor accounts receive them.</p>
          <Link href="/dashboard" className="mt-4 inline-block font-semibold text-red-700 hover:underline">
            Go to your dashboard
          </Link>
        </Card>
      </div>
    );
  }

  function pickLocation(p: LatLng) {
    setLocation(p);
    setFieldErrors((errors) => {
      const rest = { ...errors };
      delete rest.location;
      return rest;
    });
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!location) {
      setFieldErrors({ location: 'Click the map to pin the hospital' });
      return;
    }
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      const created = await authFetch<OwnBloodRequest>('/requests', {
        method: 'POST',
        body: JSON.stringify({
          patientName,
          bloodGroup,
          unitsNeeded,
          hospitalName,
          contactPhone,
          city,
          location,
          urgency,
          expiresInHours,
          note: note.trim() || undefined,
        }),
      });
      router.push(`/requests/${created.id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError('Could not post the request. Please try again.');
      }
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-bold">Request blood</h1>
      <p className="mt-1 text-stone-600">
        We alert eligible donors with a matching blood group near the hospital, nearest first.
      </p>

      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-6">
        <FormError message={error} />

        <Card className="flex flex-col gap-4">
          <Field label="Patient name" error={fieldErrors.patientName}>
            <Input
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              invalid={!!fieldErrors.patientName}
            />
          </Field>

          <Field label="Patient’s blood group" error={fieldErrors.bloodGroup}>
            <BloodGroupPicker value={bloodGroup} onChange={setBloodGroup} />
          </Field>

          <Field label="Units needed" error={fieldErrors.unitsNeeded} hint="We alert about 3 donors for each unit">
            <Input
              type="number"
              required
              min={1}
              max={10}
              value={unitsNeeded}
              onChange={(e) => setUnitsNeeded(Number(e.target.value))}
              invalid={!!fieldErrors.unitsNeeded}
            />
          </Field>

          <Field label="How urgent is it?" error={fieldErrors.urgency}>
            <ChoiceButtons options={URGENCIES} value={urgency} onChange={setUrgency} label={URGENCY_LABEL} columns={3} />
          </Field>
        </Card>

        <Card className="flex flex-col gap-4">
          <Field label="Hospital" error={fieldErrors.hospitalName}>
            <Input
              required
              placeholder="e.g. PIMS, Holy Family Hospital"
              value={hospitalName}
              onChange={(e) => setHospitalName(e.target.value)}
              invalid={!!fieldErrors.hospitalName}
            />
          </Field>

          <Field label="Contact number" error={fieldErrors.contactPhone} hint="Shared only with donors who say they are coming">
            <Input
              type="tel"
              required
              placeholder="0300 1234567"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              invalid={!!fieldErrors.contactPhone}
            />
          </Field>
          <Field label="City" error={fieldErrors.city}>
            <Select value={city} onChange={(e) => setCity(e.target.value)}>
              {CITIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>

          <div className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-stone-800">Hospital location</span>
            <LocationPicker value={location} onChange={pickLocation} />
            {fieldErrors.location ? (
              <span className="text-red-700" role="alert">
                {fieldErrors.location}
              </span>
            ) : (
              <span className="text-stone-500">
                {location ? 'Pinned. Click the map to move it.' : 'Click the map where the hospital is.'}
              </span>
            )}
          </div>
        </Card>

        <Card className="flex flex-col gap-4">
          <Field label="Keep the request open for" error={fieldErrors.expiresInHours}>
            <ChoiceButtons options={DURATIONS} value={expiresInHours} onChange={setExpiresInHours} label={(h) => `${h} hours`} />
          </Field>

          <Field label="Note for donors (optional)" error={fieldErrors.note} hint="e.g. ward, contact desk, timing">
            <textarea
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-base outline-none focus:border-red-700 focus:ring-2 focus:ring-red-700/20"
            />
          </Field>
        </Card>

        <div>
          <Button type="submit" disabled={pending || !bloodGroup}>
            {pending ? 'Finding donors…' : 'Post request and alert donors'}
          </Button>
        </div>
      </form>
    </div>
  );
}
