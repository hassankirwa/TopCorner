import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { BookingStatus, PaymentStatus } from '@prisma/client';
import { Job } from 'bullmq';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { JOBS, QUEUES } from '../../infra/bullmq/queues';

@Injectable()
@Processor(QUEUES.BOOKINGS)
export class BookingsProcessor extends WorkerHost {
  private readonly logger = new Logger(BookingsProcessor.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== JOBS.EXPIRE_BOOKING_HOLD) {
      return;
    }
    const { bookingId } = job.data as { bookingId: string };
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) {
      return;
    }
    const expirable =
      (booking.status === BookingStatus.HELD || booking.status === BookingStatus.PAYMENT_PENDING) &&
      booking.holdExpiresAt !== null &&
      booking.holdExpiresAt <= new Date();
    if (!expirable) {
      return;
    }
    await this.prisma.$transaction([
      this.prisma.booking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.EXPIRED },
      }),
      this.prisma.paymentIntent.updateMany({
        where: { bookingId, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.CANCELLED, failureReason: 'Hold expired' },
      }),
    ]);
    this.logger.log(`Expired booking hold ${bookingId}`);
  }
}
