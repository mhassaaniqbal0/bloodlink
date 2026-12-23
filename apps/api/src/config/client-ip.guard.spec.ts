import { Controller, Get, type INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ClientIpThrottlerGuard } from './client-ip.guard.js';

@Controller()
class PingController {
  @Get()
  ping() {
    return 'ok';
  }
}

async function start(header?: string): Promise<INestApplication> {
  const module = await Test.createTestingModule({
    imports: [
      ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 2 }] }),
    ],
    controllers: [PingController],
    providers: [
      { provide: ConfigService, useValue: { get: () => header } },
      { provide: APP_GUARD, useClass: ClientIpThrottlerGuard },
    ],
  }).compile();
  return module.createNestApplication().init();
}

describe('ClientIpThrottlerGuard', () => {
  let app: INestApplication;
  const hit = async (headers: Record<string, string>) =>
    (await request(app.getHttpServer()).get('/').set(headers)).status;

  afterEach(() => app.close());

  it('limits each visitor separately behind a proxy', async () => {
    app = await start('cf-connecting-ip');
    const a = { 'CF-Connecting-IP': '203.0.113.1' };
    expect([await hit(a), await hit(a), await hit(a)]).toEqual([200, 200, 429]);
    expect(await hit({ 'CF-Connecting-IP': '203.0.113.2' })).toBe(200);
  });

  it('is not fooled by x-forwarded-for or a header that is not an address', async () => {
    app = await start('cf-connecting-ip');
    expect(await hit({ 'X-Forwarded-For': '198.51.100.1' })).toBe(200);
    expect(await hit({ 'X-Forwarded-For': '198.51.100.2' })).toBe(200);
    expect(await hit({ 'CF-Connecting-IP': 'made-up' })).toBe(429);
  });

  it('ignores the header when no proxy is configured', async () => {
    app = await start(undefined);
    for (const n of [1, 2])
      expect(await hit({ 'CF-Connecting-IP': `203.0.113.${n}` })).toBe(200);
    expect(await hit({ 'CF-Connecting-IP': '203.0.113.3' })).toBe(429);
  });
});
