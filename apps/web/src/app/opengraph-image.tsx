import { ImageResponse } from 'next/og';

export const alt = 'BloodLink: find blood donors near the hospital in Islamabad and Rawalpindi';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** The hospital, in image pixels. The 5, 10 and 25 km rings are drawn to scale around it. */
const HOSPITAL = { x: 900, y: 315 };
const PIXELS_PER_KM = 10.6;
const RINGS_KM = [25, 10, 5];

/** Example donors, in km from the hospital. Alerted ones sit inside the 10 km ring. */
const DONORS = [
  { x: -4.2, y: 1.8, alerted: true },
  { x: 3.6, y: 2.8, alerted: true },
  { x: 6.2, y: -5, alerted: true },
  { x: -6.4, y: -5, alerted: true },
  { x: -1.5, y: 7.6, alerted: true },
  { x: -15, y: -9, alerted: false },
  { x: 14, y: -13, alerted: false },
  { x: 18, y: 6, alerted: false },
  { x: -12, y: 14, alerted: false },
  { x: 7, y: 17, alerted: false },
];

/** The card shown when a BloodLink address is shared on LinkedIn, WhatsApp and similar. */
export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: '#fafaf9', color: '#1c1917' }}>
      <svg width="1200" height="630" viewBox="0 0 1200 630" style={{ position: 'absolute', top: 0, left: 0 }}>
        {RINGS_KM.map((km) => (
          <circle
            key={km}
            cx={HOSPITAL.x}
            cy={HOSPITAL.y}
            r={km * PIXELS_PER_KM}
            fill={km === 25 ? '#ffffff' : '#b91c1c'}
            fillOpacity={km === 25 ? 1 : 0.06}
            stroke={km === 25 ? '#a8a29e' : '#b91c1c'}
            strokeOpacity={km === 25 ? 0.7 : 0.45}
            strokeWidth={2}
          />
        ))}
        {DONORS.map(({ x, y, alerted }) => (
          <circle
            key={`${x},${y}`}
            cx={HOSPITAL.x + x * PIXELS_PER_KM}
            cy={HOSPITAL.y + y * PIXELS_PER_KM}
            r={9}
            fill={alerted ? '#b91c1c' : '#a8a29e'}
          />
        ))}
      </svg>
      {RINGS_KM.map((km) => (
        <div
          key={km}
          style={{
            position: 'absolute',
            left: HOSPITAL.x - 40,
            top: HOSPITAL.y - km * PIXELS_PER_KM - 13,
            width: 80,
            height: 26,
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', padding: '0 7px', borderRadius: 6, background: '#ffffff', color: '#57534e', fontSize: 18 }}>
            {`${km} km`}
          </div>
        </div>
      ))}
      <div
        style={{
          position: 'absolute',
          left: HOSPITAL.x - 30,
          top: HOSPITAL.y - 22,
          width: 60,
          height: 44,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 8,
          background: '#1c1917',
          color: '#ffffff',
          fontSize: 26,
        }}
      >
        B+
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: 640, padding: '64px 0 64px 72px' }}>
        <div style={{ display: 'flex', alignItems: 'center', fontSize: 36 }}>
          <svg width="36" height="36" viewBox="0 0 20 20" style={{ marginRight: 14 }}>
            <path fill="#b91c1c" d="M10 0S2 8.5 2 12.5a8 7.5 0 0 0 16 0C18 8.5 10 0 10 0Z" />
          </svg>
          BloodLink
        </div>
        <div style={{ display: 'flex', fontSize: 62, lineHeight: 1.1, letterSpacing: '-0.02em' }}>
          Find blood donors near the hospital
        </div>
        <div style={{ display: 'flex', fontSize: 30, color: '#57534e' }}>Islamabad and Rawalpindi</div>
      </div>
    </div>,
    size,
  );
}
