import { Body, Controller, Get, HttpCode, HttpStatus, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { PayoutsService } from './payouts.service';

class UpsertPayoutProfileDto {
  @ApiProperty({ example: 'Kasarani Sports Arena Ltd' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  businessName: string;

  @ApiProperty({ example: '044', description: 'Paystack settlement bank code' })
  @IsString()
  @IsNotEmpty()
  bankCode: string;

  @ApiProperty({ example: '0123456789' })
  @IsString()
  @Matches(/^\d{6,20}$/)
  accountNumber: string;
}

@ApiTags('payouts')
@ApiBearerAuth()
@Controller('me')
export class PayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @Post('become-owner')
  @HttpCode(HttpStatus.OK)
  becomeOwner(@CurrentUser() user: AuthenticatedUser) {
    return this.payouts.becomeOwner(user.id);
  }

  @Put('payout-profile')
  upsertProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpsertPayoutProfileDto) {
    return this.payouts.upsertProfile(user.id, dto);
  }

  @Get('payout-profile')
  getProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.payouts.getProfile(user.id);
  }
}
