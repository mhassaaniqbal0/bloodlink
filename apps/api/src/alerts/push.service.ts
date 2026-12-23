import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sendNotification, WebPushError } from 'web-push';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** What the service worker shows. `url` is a path in the web app, opened on tap. */
export interface PushMessage {
  title: string;
  body: string;
  url: string;
  /** Messages with the same tag replace each other instead of piling up. */
  tag?: string;
}

/** Sends Web Push notifications to every device a user has switched alerts on for. */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly vapid: {
    subject: string;
    publicKey: string;
    privateKey: string;
  } | null;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
  ) {
    const publicKey = config.get('VAPID_PUBLIC_KEY', { infer: true });
    const privateKey = config.get('VAPID_PRIVATE_KEY', { infer: true });
    this.vapid =
      publicKey && privateKey
        ? {
            subject: config.get('VAPID_SUBJECT', { infer: true }),
            publicKey,
            privateKey,
          }
        : null;
    if (!this.vapid)
      this.logger.warn('VAPID keys are not set: push alerts are switched off.');
  }

  /** The key browsers need to subscribe, or null when push is switched off. */
  get publicKey(): string | null {
    return this.vapid?.publicKey ?? null;
  }

  async saveSubscription(
    userId: string,
    sub: { endpoint: string; keys: { p256dh: string; auth: string } },
  ): Promise<void> {
    // A device belongs to whoever subscribed last on it (shared phones, switching accounts).
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: sub.endpoint },
      create: {
        userId,
        endpoint: sub.endpoint,
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
      },
      update: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    });
  }

  async removeSubscription(userId: string, endpoint: string): Promise<void> {
    await this.prisma.pushSubscription.deleteMany({
      where: { userId, endpoint },
    });
  }

  /** Sends one message per user. Returns the users with at least one device that accepted it. */
  async sendToUsers(
    messages: { userId: string; message: PushMessage }[],
  ): Promise<Set<string>> {
    const reached = new Set<string>();
    if (!this.vapid || messages.length === 0) return reached;
    const byUser = new Map(messages.map((m) => [m.userId, m.message]));
    const subs = await this.prisma.pushSubscription.findMany({
      where: { userId: { in: [...byUser.keys()] } },
    });

    const results = await Promise.allSettled(
      subs.map((s) =>
        sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(byUser.get(s.userId)),
          {
            vapidDetails: this.vapid!,
            TTL: 6 * 3600,
            urgency: 'high',
            timeout: 10_000,
          },
        ),
      ),
    );

    const gone: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') return void reached.add(subs[i].userId);
      const err = r.reason as unknown;
      // 404/410: the browser unsubscribed or the subscription expired. Stop sending to it.
      if (
        err instanceof WebPushError &&
        (err.statusCode === 404 || err.statusCode === 410)
      )
        gone.push(subs[i].id);
      else this.logger.warn(`Push to a device failed: ${String(err)}`);
    });
    if (gone.length > 0)
      await this.prisma.pushSubscription.deleteMany({
        where: { id: { in: gone } },
      });
    return reached;
  }
}
