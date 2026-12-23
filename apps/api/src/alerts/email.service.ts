import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Made-up addresses used by tests, the seed and the demo accounts. Never emailed. */
const TEST_ADDRESS = /@([a-z0-9-]+\.)*bloodlink$/i;
const RESEND_BATCH_LIMIT = 100;

/** Sends email through Resend's batch API (one request for up to 100 emails, to stay inside rate limits). */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly apiKey: string | undefined;
  private readonly from: string;

  constructor(config: ConfigService<Env, true>) {
    this.apiKey = config.get('RESEND_API_KEY', { infer: true });
    this.from = config.get('EMAIL_FROM', { infer: true });
    if (!this.apiKey)
      this.logger.warn(
        'RESEND_API_KEY is not set: email alerts are switched off.',
      );
  }

  get enabled(): boolean {
    return !!this.apiKey;
  }

  /** Returns the addresses whose email Resend accepted. Never throws. */
  async send(emails: Email[]): Promise<Set<string>> {
    const sent = new Set<string>();
    const real = emails.filter((e) => !TEST_ADDRESS.test(e.to));
    if (!this.apiKey || real.length === 0) return sent;

    for (let i = 0; i < real.length; i += RESEND_BATCH_LIMIT) {
      const batch = real
        .slice(i, i + RESEND_BATCH_LIMIT)
        .map((e) => ({ from: this.from, ...e }));
      try {
        const res = await fetch('https://api.resend.com/emails/batch', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(batch),
          signal: AbortSignal.timeout(15_000),
        });
        if (res.ok) batch.forEach((e) => sent.add(e.to));
        else
          this.logger.warn(
            `Resend refused ${batch.length} emails: ${res.status} ${await res.text()}`,
          );
      } catch (err) {
        this.logger.warn(`Could not reach Resend: ${String(err)}`);
      }
    }
    return sent;
  }
}
