import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { ApiTags } from '@nestjs/swagger';
import { Queue } from 'bullmq';
import { Public } from './common/decorators/public.decorator';
import { PrismaService } from './infra/prisma/prisma.service';
import { QUEUES } from './infra/bullmq/queues';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(QUEUES.OUTBOX) private readonly queue: Queue,
  ) {}

  @Public()
  @Get()
  async check() {
    const checks: Record<string, string> = {};
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      checks.database = 'up';
    } catch {
      checks.database = 'down';
    }
    try {
      const client = (await this.queue.client) as unknown as { ping(): Promise<string> };
      await client.ping();
      checks.redis = 'up';
    } catch {
      checks.redis = 'down';
    }
    if (Object.values(checks).includes('down')) {
      throw new ServiceUnavailableException({ status: 'degraded', checks });
    }
    return { status: 'ok', checks };
  }
}
