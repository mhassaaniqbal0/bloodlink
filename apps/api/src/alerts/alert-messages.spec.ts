import { describe, expect, it } from 'vitest';
import {
  pledgePush,
  requestEmail,
  requestPush,
  type RequestAlert,
} from './alert-messages.js';

const alert: RequestAlert = {
  requestId: 'r1',
  bloodGroup: 'B+',
  hospitalName: 'PIMS <Emergency>',
  city: 'Islamabad',
  urgency: 'CRITICAL',
  distanceKm: 3.7,
  expiresAt: new Date('2026-12-23T10:00:00Z'),
};

describe('alert messages', () => {
  it('builds a push alert that links to the request', () => {
    expect(requestPush(alert)).toEqual({
      title: 'Critical: B+ blood needed 3.7 km away',
      body: 'PIMS <Emergency>, Islamabad. Tap to see if you can help.',
      url: '/requests/r1',
      tag: 'request-r1',
    });
    expect(requestPush({ ...alert, urgency: 'NORMAL' }).title).toBe(
      'B+ blood needed 3.7 km away',
    );
  });

  it('escapes text in the email HTML and links to the web app', () => {
    const email = requestEmail(
      'ali@example.com',
      'Ali <b>',
      alert,
      'https://bloodlink.app',
    );
    expect(email.to).toBe('ali@example.com');
    expect(email.subject).toBe('Critical: B+ blood needed 3.7 km from you');
    expect(email.html).toContain('PIMS &lt;Emergency&gt;');
    expect(email.html).toContain('Ali &lt;b&gt;');
    expect(email.html).not.toContain('<Emergency>');
    expect(email.html).toContain('href="https://bloodlink.app/requests/r1"');
    expect(email.text).toContain('https://bloodlink.app/requests/r1');
  });

  it('tells the requester how many donors are coming', () => {
    expect(pledgePush('r1', 'Sara', 1, 2)).toMatchObject({
      title: 'Sara is on the way',
      body: '1 of 2 donors coming. Tap to see their number.',
      url: '/requests/r1',
    });
  });
});
