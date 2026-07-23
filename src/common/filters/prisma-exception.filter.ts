import { ArgumentsHost, Catch, ConflictException, ExceptionFilter, HttpStatus, NotFoundException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@prisma/client';

/**
 * Maps Prisma known errors to HTTP responses. The 23P01 exclusion-constraint
 * violation (booking overlap) surfaces as a generic PrismaClientKnownRequestError
 * P2010 or unknown error, so we also inspect the message.
 */
@Catch()
export class PrismaExceptionFilter extends BaseExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      switch (exception.code) {
        case 'P2002':
          return super.catch(new ConflictException('A record with these unique values already exists'), host);
        case 'P2025':
          return super.catch(new NotFoundException('Record not found'), host);
      }
    }
    const message = exception instanceof Error ? exception.message : '';
    if (message.includes('23P01') || message.includes('bookings_no_overlap')) {
      return super.catch(
        new ConflictException('This time slot is no longer available'),
        host,
      );
    }
    if (exception instanceof Prisma.PrismaClientValidationError) {
      const response = host.switchToHttp().getResponse();
      return response.status(HttpStatus.BAD_REQUEST).json({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Invalid data for this operation',
        error: 'Bad Request',
      });
    }
    super.catch(exception, host);
  }
}
