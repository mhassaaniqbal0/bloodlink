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

  /**
   * Alerts every donor matched to a new request, and records which of them were
   * really sent one. A donor with alerts off on every device, and no email, is
   * matched but not alerted. Returns how many were alerted.
   */
  async requestPosted(requestId: string): Promise<number> {
    return this.alertDonors(requestId);
  }

  /** The same, for donors matched after the request was posted. Only they are alerted. */
  async donorsJoined(requestId: string, donorIds: string[]): Promise<number> {
    return this.alertDonors(requestId, donorIds);
  }

  private async alertDonors(
    requestId: string,
    joined?: string[],
  ): Promise<number> {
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
            where: joined ? { donorId: { in: joined } } : undefined,
            select: {
              distanceKm: true,
              donor: {
                select: {
                  user: {
                    select: {
                      id: true,
                      name: true,
                      email: true,
                      demoGroup: true,
                    },
                  },
                },
              },
            },
          },
        },
      });
      if (!request) return 0;
      if (request.matches.length === 0) {
        // Nobody to alert yet is still a recorded round: donors who join later are counted from here.
        if (!joined)
          await this.prisma.bloodRequest.update({
            where: { id: requestId },
            data: { alertsSentAt: new Date() },
          });
        return 0;
      }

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
      const [pushed, emailed] = await Promise.all([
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
      const reached = alerts
        .filter(
          (a) =>
            pushed.has(a.user.id) ||
            emailed.has(a.user.email) ||
            a.user.demoGroup !== null, // made-up donors: shown as alerted so the demo looks like the real thing
        )
        .map((a) => a.user.id);
      const now = new Date();
      await this.prisma.$transaction([
        this.prisma.requestMatch.updateMany({
          where: { requestId, donorId: { in: reached } },
          data: { alertedAt: now },
        }),
        // Null after the first round means it wasn't recorded, so later rounds leave it alone.
        ...(joined
          ? []
          : [
              this.prisma.bloodRequest.update({
                where: { id: requestId },
                data: { alertsSentAt: now },
              }),
            ]),
      ]);
      return reached.length;
    } catch (err) {
      this.logger.error(
        `Could not send alerts for request ${requestId}: ${String(err)}`,
      );
      return 0;
    }
  }

  /** Tells the requester that a donor pledged. Push only: the requester is usually watching the page. */
  async donorPledged(requestId: string, donorId: string): Promise<void> {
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
      if (!request || !donor) return;
      await this.push.sendToUsers([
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
    }
  }
}
