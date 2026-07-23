import { Global, Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PaystackProvider } from './paystack.provider';
import { PAYMENT_PROVIDER } from './payment-provider.interface';

@Global()
@Module({
  controllers: [PaymentsController],
  providers: [PaymentsService, { provide: PAYMENT_PROVIDER, useClass: PaystackProvider }],
  exports: [PaymentsService, PAYMENT_PROVIDER],
})
export class PaymentsModule {}
