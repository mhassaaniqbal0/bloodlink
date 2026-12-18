'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BLOOD_GROUPS } from '@bloodlink/shared';
import { Button, Card, Field, FormError, Input, Select } from '@/components/ui';
import { RequireAuth } from '@/components/require-auth';
import type { LatLng } from '@/components/location-picker';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { DonorProfile } from '@/lib/types';

// Leaflet reads `window` when imported, so the map only loads in the browser.
const LocationPicker = dynamic(() => import('@/components/location-picker'), {
  ssr: false,
  loading: () => <div className="h-80 w-full animate-pulse rounded-xl bg-stone-200" />,
});

const RADII = [5, 10, 25, 50];
const CITIES = ['Islamabad', 'Rawalpindi', 'Lahore', 'Karachi', 'Peshawar', 'Multan', 'Faisalabad', 'Quetta'];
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
        setLocation(p.location);
        setRadius(p.notifyRadiusKm);
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, [authFetch]);

  if (user?.role !== 'DONOR') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Card>
          <p>Donor profiles are for donor accounts.</p>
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
      <h1 className="text-2xl font-bold">{editing ? 'Edit your donor profile' : 'Set up your donor profile'}</h1>
      <p className="mt-1 text-stone-600">
        This decides which requests reach you. Your exact location is never shown to anyone.
      </p>

      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-6">
        <FormError message={error} />

        <Card className="flex flex-col gap-4">
          <Field label="Blood group" error={fieldErrors.bloodGroup}>
            <div className="grid grid-cols-4 gap-2">
              {BLOOD_GROUPS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setBloodGroup(g)}
                  aria-pressed={bloodGroup === g}
                  className={`rounded-lg border py-2.5 text-base font-bold ${
                    bloodGroup === g
                      ? 'border-red-700 bg-red-700 text-white'
                      : 'border-stone-300 bg-white text-stone-800 hover:border-red-700'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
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
              <input type="checkbox" checked={neverDonated} onChange={(e) => setNeverDonated(e.target.checked)} />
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

        <Card className="flex flex-col gap-4">
          <Field label="City" error={fieldErrors.city}>
            <Select value={city} onChange={(e) => setCity(e.target.value)}>
              {CITIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>

          <div className="flex flex-col gap-1.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-medium text-stone-800">Your location</span>
              <button
                type="button"
                onClick={locateMe}
                disabled={locating}
                className="font-semibold text-red-700 hover:underline disabled:opacity-50"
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

          <Field label="Alert me about requests within">
            <div className="grid grid-cols-4 gap-2">
              {RADII.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRadius(r)}
                  aria-pressed={radius === r}
                  className={`rounded-lg border py-2 text-sm font-semibold ${
                    radius === r ? 'border-red-700 bg-red-50 text-red-800' : 'border-stone-300 bg-white text-stone-700'
                  }`}
                >
                  {r} km
                </button>
              ))}
            </div>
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
