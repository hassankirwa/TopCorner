import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { OutboxService } from './outbox.service';
import { OutboxProcessor } from './outbox.processor';
import { QUEUES } from '../bullmq/queues';

@Global()
@Module({
  imports: [BullModule.registerQueue({ name: QUEUES.OUTBOX })],
  providers: [OutboxService, OutboxProcessor],
  exports: [OutboxService],
})
export class OutboxModule {}
