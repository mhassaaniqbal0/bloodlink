'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { formatGroup } from '@/lib/blood';
import { BloodLabel } from './blood-label';

/** Drawn to scale: 16 units are 1 km. */
const KM = 16;
const CENTER = { x: 232, y: 190 };

/** Example donors, placed by distance and direction from the hospital, nearest first. */
const DONORS = [
  { group: 'O+', km: 2.6, deg: 215 },
  { group: 'B+', km: 3.9, deg: 20 },
  { group: 'AB+', km: 4.4, deg: 100 },
  { group: 'A+', km: 6.2, deg: 185 },
  { group: 'A-', km: 6.6, deg: 285 },
  { group: 'O-', km: 6.8, deg: 145 },
  { group: 'B+', km: 7.4, deg: 325 },
  { group: 'B-', km: 8.3, deg: 60 },
  { group: 'O+', km: 8.6, deg: 250 },
];
const MATCHING = ['O-', 'O+', 'B-', 'B+'];

/** When each search ring starts to grow, in ms. The second waits until the first has found its donors. */
const RINGS = [
  { km: 5, at: 300 },
  { km: 10, at: 1700 },
];
const LAST_NOTE_AT = 3100;

const at = (ms: number) => ({ '--at': `${ms}ms` }) as CSSProperties;

/** A donor is alerted as the ring that contains them reaches their distance. */
function alertAt(km: number): number {
  const ring = RINGS.find((r) => km <= r.km)!;
  return Math.round(ring.at + 200 + (km / ring.km) * 600);
}

/** An example search: which donors around a hospital are alerted for a B+ request, and which are not. */
export function SearchMap() {
  const ref = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(false);

  // On a phone the map starts below the first screen, so wait until it is seen.
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setPlaying(true);
        observer.disconnect();
      },
      { threshold: 0.5 },
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <figure
      ref={ref}
      data-playing={playing}
      className="search-map overflow-hidden rounded-2xl border border-stone-900/10 bg-white"
    >
      <svg
        viewBox="0 0 480 380"
        className="block w-full bg-stone-100"
        role="img"
        aria-label="Example: a B positive request reaches six matching donors within 10 km of the hospital. Donors with other blood groups are not alerted."
      >
        {RINGS.map((r) => (
          <circle
            key={r.km}
            cx={CENTER.x}
            cy={CENTER.y}
            r={r.km * KM}
            className="map-ring fill-red-700/5 stroke-red-700/40"
            style={at(r.at)}
          />
        ))}

        {DONORS.map(({ group, km, deg }) => {
          const x = Math.round(CENTER.x + km * KM * Math.cos((deg * Math.PI) / 180));
          const y = Math.round(CENTER.y + km * KM * Math.sin((deg * Math.PI) / 180));
          const label = (className: string) => (
            <text x={x} y={y + 5} textAnchor="middle" fontSize={14} className={`font-medium ${className}`}>
              {formatGroup(group)}
            </text>
          );
          return (
            <g key={`${group}-${deg}`}>
              <circle cx={x} cy={y} r={17} className="fill-stone-100 stroke-stone-400" />
              {label('fill-stone-500')}
              {MATCHING.includes(group) ? (
                <g className="map-alert" style={at(alertAt(km))}>
                  <circle cx={x} cy={y} r={18} className="fill-red-700 stroke-white" strokeWidth={2} />
                  {label('fill-white')}
                </g>
              ) : null}
            </g>
          );
        })}

        <rect x={CENTER.x - 14} y={CENTER.y - 14} width={28} height={28} rx={6} className="fill-stone-900" />
        <path
          d={`M${CENTER.x} ${CENTER.y - 7}v14M${CENTER.x - 7} ${CENTER.y}h14`}
          className="stroke-white"
          strokeWidth={3}
        />

        {RINGS.map((r) => (
          <text
            key={r.km}
            x={CENTER.x}
            y={CENTER.y - r.km * KM + 5}
            textAnchor="middle"
            fontSize={15}
            className="map-fade fill-stone-600 stroke-stone-100 [paint-order:stroke]"
            strokeWidth={6}
            style={at(r.at + 600)}
          >
            {r.km} km
          </text>
        ))}
        <text x={464} y={364} textAnchor="end" fontSize={15} className="map-fade fill-stone-500" style={at(LAST_NOTE_AT)}>
          Not widened to 25 km
        </text>
      </svg>
      <figcaption className="flex items-center gap-4 border-t border-stone-900/10 p-4">
        <BloodLabel group="B+" />
        <div className="text-sm">
          <p className="font-medium">Example: 2 units needed for a B+ patient</p>
          <p className="mt-1 text-stone-600">6 matching donors within 10 km are alerted. The other 3 are not disturbed.</p>
        </div>
      </figcaption>
    </figure>
  );
}
