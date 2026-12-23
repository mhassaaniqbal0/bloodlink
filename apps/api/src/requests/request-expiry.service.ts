import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { RequestsService } from './requests.service.js';

/**
 * Marks requests past their deadline as EXPIRED. Reads already treat them as
 * expired (`effectiveStatus`); this keeps the stored status honest and tells
 * open pages to refresh.
 */
@Injectable()
export class RequestExpiryService {
  private readonly logger = new Logger(RequestExpiryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly requests: RequestsService,
  ) {}

  /** Runs together with the donor top-up, so the database can pause in between. */
  @Cron(CronExpression.EVERY_30_MINUTES, { name: 'expire-requests' })
  async expireDue(now = new Date()): Promise<number> {
    const due = await this.prisma.bloodRequest.findMany({
      where: { status: { in: ['OPEN', 'COVERED'] }, expiresAt: { lte: now } },
      select: { id: true },
      take: 500,
    });
    if (due.length === 0) return 0;
    const ids = due.map((r) => r.id);
    // The status check again, in case a request was cancelled in the meantime.
    const { count } = await this.prisma.bloodRequest.updateMany({
      where: { id: { in: ids }, status: { in: ['OPEN', 'COVERED'] } },
      data: { status: 'EXPIRED' },
    });
    await Promise.all(ids.map((id) => this.requests.announce(id)));
    this.logger.log(`Expired ${count} request(s)`);
    return count;
  }
}
