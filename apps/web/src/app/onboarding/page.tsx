'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BloodGroupPicker, ChoiceButtons } from '@/components/choices';
import { Button, Card, Field, FormError, Input, Select, textLink } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import type { LatLng } from '@/components/location-picker';
import { ApiError, formatPhone } from '@/lib/api';
import { CITIES } from '@/lib/constants';
import { useAuth } from '@/lib/auth';
import type { DonorProfile } from '@/lib/types';

// Leaflet reads `window` when imported, so the map only loads in the browser.
const LocationPicker = dynamic(() => import('@/components/location-picker'), {
  ssr: false,
  loading: () => <div className="h-80 w-full rounded-lg bg-stone-200" />,
});

const RADII = [5, 10, 25, 50];
const today = () => new Date().toISOString().slice(0, 10);

export default function OnboardingPage() {
  return (
    <RequireAuth>
      <DonorProfileForm />
    </RequireAuth>
  );
}

function DonorProfileForm() {
  const { user, authFetch } = useAuth();
  const router = useRouter();
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [bloodGroup, setBloodGroup] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [neverDonated, setNeverDonated] = useState(true);
  const [lastDonationAt, setLastDonationAt] = useState('');
  const [city, setCity] = useState('Islamabad');
  const [phone, setPhone] = useState(user?.phone ? formatPhone(user.phone) : '');
  const [location, setLocation] = useState<LatLng | null>(null);
  const [radius, setRadius] = useState(10);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [locating, setLocating] = useState(false);

  // Editing an existing profile: start from what was saved.
  useEffect(() => {
    authFetch<DonorProfile>('/donors/me')
      .then((p) => {
        setEditing(true);
        setBloodGroup(p.bloodGroup);
        setDateOfBirth(p.dateOfBirth);
        setNeverDonated(!p.lastDonationAt);
        setLastDonationAt(p.lastDonationAt ?? '');
        setCity(p.city);
        if (p.phone) setPhone(formatPhone(p.phone));
        setLocation(p.location);
        setRadius(p.notifyRadiusKm);
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, [authFetch]);

  if (user?.role === 'HOSPITAL') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Card>
          <p>Donor profiles are for people. Hospital accounts can only request blood.</p>
          <Link href="/dashboard" className={`mt-4 inline-block ${textLink}`}>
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

  function locateMe() {
    if (!navigator.geolocation) return setError('Your browser cannot share its location. Click the map instead.');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        pickLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      () => {
        setError('Could not get your location. Click the map instead.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!location) {
      setFieldErrors({ location: 'Click the map to place your pin' });
      return;
    }
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      await authFetch<DonorProfile>('/donors/me', {
        method: 'PUT',
        body: JSON.stringify({
          bloodGroup,
          dateOfBirth,
          lastDonationAt: neverDonated ? null : lastDonationAt,
          city,
          phone,
          location,
          notifyRadiusKm: radius,
        }),
      });
      router.push('/dashboard');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError('Could not save your profile. Please try again.');
      }
      setPending(false);
    }
  }

  if (!loaded) return <p className="mx-auto max-w-2xl px-4 py-12 text-stone-500">Loading…</p>;

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-medium">{editing ? 'Edit your donor profile' : 'Set up your donor profile'}</h1>
      <p className="mt-2 text-stone-600">
        This decides which requests reach you. Your exact location is never shown to anyone.
      </p>

      <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-6">
        <FormError message={error} />

        <Card className="flex flex-col gap-6">
          <Field label="Blood group" error={fieldErrors.bloodGroup} group>
            <BloodGroupPicker value={bloodGroup} onChange={setBloodGroup} />
          </Field>

          <Field label="Date of birth" error={fieldErrors.dateOfBirth} hint="Donors must be 18–60 years old">
            <Input
              type="date"
              required
              max={today()}
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              invalid={!!fieldErrors.dateOfBirth}
            />
          </Field>

          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-stone-900"
                checked={neverDonated}
                onChange={(e) => setNeverDonated(e.target.checked)}
              />
              I have never donated blood
            </label>
            {!neverDonated && (
              <Field
                label="Last donation"
                error={fieldErrors.lastDonationAt}
                hint="You can donate again 90 days after this date"
              >
                <Input
                  type="date"
                  required
                  max={today()}
                  value={lastDonationAt}
                  onChange={(e) => setLastDonationAt(e.target.value)}
                  invalid={!!fieldErrors.lastDonationAt}
                />
              </Field>
            )}
          </div>
        </Card>

        <Card className="flex flex-col gap-6">
          <Field label="Mobile number" error={fieldErrors.phone} hint="Shared only with a requester after you tap “I’m going”">
            <Input
              type="tel"
              required
              placeholder="0300 1234567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              invalid={!!fieldErrors.phone}
            />
          </Field>
          <Field label="City" error={fieldErrors.city}>
            <Select value={city} onChange={(e) => setCity(e.target.value)}>
              {CITIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>

          <div className="flex flex-col gap-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-medium text-stone-800">Your location</span>
              <button
                type="button"
                onClick={locateMe}
                disabled={locating}
                className={`${textLink} disabled:opacity-50`}
              >
                {locating ? 'Finding you…' : 'Use my current location'}
              </button>
            </div>
            <LocationPicker value={location} onChange={pickLocation} radiusKm={radius} />
            {fieldErrors.location ? (
              <span className="text-red-700" role="alert">
                {fieldErrors.location}
              </span>
            ) : (
              <span className="text-stone-500">
                {location
                  ? `Pinned at ${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}. Click the map to move it.`
                  : 'Click the map near your home or workplace.'}
              </span>
            )}
          </div>

          <Field label="Alert me about requests within" group>
            <ChoiceButtons options={RADII} value={radius} onChange={setRadius} label={(r) => `${r} km`} />
          </Field>
        </Card>

        <div className="flex gap-3">
          <Button type="submit" disabled={pending || !bloodGroup}>
            {pending ? 'Saving…' : editing ? 'Save changes' : 'Save and continue'}
          </Button>
          {editing && (
            <Button type="button" variant="secondary" onClick={() => router.push('/dashboard')}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
