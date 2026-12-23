import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { fromDbBloodGroup } from '../donors/blood-group.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { pledgePush, requestEmail, requestPush } from './alert-messages.js';
import { EmailService } from './email.service.js';
import { PushService } from './push.service.js';

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Tells people about a request outside the app: push to their devices and email.
 * Called after the change is saved. It never throws, so a failed alert can't undo a request or a pledge.
 */
@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name);
  private readonly webOrigin: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
    private readonly email: EmailService,
    config: ConfigService<Env, true>,
  ) {
    this.webOrigin = config.get('WEB_ORIGIN', { infer: true });
  }

  /** Alerts every donor matched to a new request. */
  async requestPosted(
    requestId: string,
  ): Promise<{ push: number; email: number }> {
    try {
      const request = await this.prisma.bloodRequest.findUnique({
        where: { id: requestId },
        select: {
          bloodGroup: true,
          hospitalName: true,
          city: true,
          urgency: true,
          expiresAt: true,
          matches: {
            select: {
              distanceKm: true,
              donor: {
                select: {
                  user: { select: { id: true, name: true, email: true } },
                },
              },
            },
          },
        },
      });
      if (!request || request.matches.length === 0)
        return { push: 0, email: 0 };

      const alerts = request.matches.map((m) => ({
        user: m.donor.user,
        alert: {
          requestId,
          bloodGroup: fromDbBloodGroup(request.bloodGroup),
          hospitalName: request.hospitalName,
          city: request.city,
          urgency: request.urgency,
          distanceKm: round1(m.distanceKm),
          expiresAt: request.expiresAt,
        },
      }));
      const [push, email] = await Promise.all([
        this.push.sendToUsers(
          alerts.map((a) => ({
            userId: a.user.id,
            message: requestPush(a.alert),
          })),
        ),
        this.email.send(
          alerts.map((a) =>
            requestEmail(a.user.email, a.user.name, a.alert, this.webOrigin),
          ),
        ),
      ]);
      return { push, email };
    } catch (err) {
      this.logger.error(
        `Could not send alerts for request ${requestId}: ${String(err)}`,
      );
      return { push: 0, email: 0 };
    }
  }

  /** Tells the requester that a donor pledged. Push only: the requester is usually watching the page. */
  async donorPledged(requestId: string, donorId: string): Promise<number> {
    try {
      const [request, donor, pledged] = await Promise.all([
        this.prisma.bloodRequest.findUnique({
          where: { id: requestId },
          select: { requesterId: true, unitsNeeded: true },
        }),
        this.prisma.user.findUnique({
          where: { id: donorId },
          select: { name: true },
        }),
        this.prisma.pledge.count({
          where: { requestId, status: { in: ['GOING', 'DONATED'] } },
        }),
      ]);
      if (!request || !donor) return 0;
      return await this.push.sendToUsers([
        {
          userId: request.requesterId,
          message: pledgePush(
            requestId,
            donor.name,
            pledged,
            request.unitsNeeded,
          ),
        },
      ]);
    } catch (err) {
      this.logger.error(
        `Could not send the pledge alert for request ${requestId}: ${String(err)}`,
      );
      return 0;
    }
  }
}
