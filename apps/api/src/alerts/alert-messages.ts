import type { Urgency } from '@prisma/client';
import type { Email } from './email.service.js';
import type { PushMessage } from './push.service.js';

/** What a matched donor is told. Kept free of the patient's name: alerts show on lock screens. */
export interface RequestAlert {
  requestId: string;
  bloodGroup: string;
  hospitalName: string;
  city: string;
  urgency: Urgency;
  distanceKm: number;
  expiresAt: Date;
}

const URGENCY_PREFIX: Record<Urgency, string> = {
  CRITICAL: 'Critical: ',
  URGENT: 'Urgent: ',
  NORMAL: '',
};

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );

const requestPath = (id: string) => `/requests/${id}`;

export function requestPush(a: RequestAlert): PushMessage {
  return {
    title: `${URGENCY_PREFIX[a.urgency]}${a.bloodGroup} blood needed ${a.distanceKm} km away`,
    body: `${a.hospitalName}, ${a.city}. Tap to see if you can help.`,
    url: requestPath(a.requestId),
    tag: `request-${a.requestId}`,
  };
}

export function requestEmail(
  to: string,
  name: string,
  a: RequestAlert,
  webOrigin: string,
): Email {
  const link = `${webOrigin}${requestPath(a.requestId)}`;
  const subject = `${URGENCY_PREFIX[a.urgency]}${a.bloodGroup} blood needed ${a.distanceKm} km from you`;
  const closes = a.expiresAt.toUTCString();
  const text = [
    `Assalam-o-Alaikum ${name},`,
    '',
    `A patient at ${a.hospitalName}, ${a.city} needs ${a.bloodGroup} blood, and your blood group can help.`,
    `The hospital is ${a.distanceKm} km from you. The request closes ${closes}.`,
    '',
    `If you can go, open the request and tap "I'm going": ${link}`,
    '',
    'You get these alerts because you are a BloodLink donor. You can pause them from your dashboard.',
  ].join('\n');
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;color:#1c1917">
  <p>Assalam-o-Alaikum ${escapeHtml(name)},</p>
  <p>A patient at <strong>${escapeHtml(a.hospitalName)}, ${escapeHtml(a.city)}</strong> needs
  <strong>${escapeHtml(a.bloodGroup)}</strong> blood, and your blood group can help.
  The hospital is <strong>${a.distanceKm} km</strong> from you.</p>
  <p><a href="${escapeHtml(link)}" style="display:inline-block;background:#b91c1c;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">See the request</a></p>
  <p style="color:#78716c;font-size:13px">The request closes ${escapeHtml(closes)}. You get these alerts because you are a BloodLink donor; you can pause them from your dashboard.</p>
</div>`;
  return { to, subject, html, text };
}

/** Tells the requester a donor is coming. */
export function pledgePush(
  requestId: string,
  donorName: string,
  pledged: number,
  needed: number,
): PushMessage {
  return {
    title: `${donorName} is on the way`,
    body: `${pledged} of ${needed} ${needed === 1 ? 'donor' : 'donors'} coming. Tap to see their number.`,
    url: requestPath(requestId),
    tag: `pledges-${requestId}`,
  };
}
