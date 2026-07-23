import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  // rawBody is required for Paystack webhook HMAC validation
  const app = await NestFactory.create(AppModule, { rawBody: true });

  // Allow the Expo app (native has no origin; web/dev sends one) to call the API.
  app.enableCors({ origin: true });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('TopCorner API')
    .setDescription('Turf booking, matches, and payments for casual football')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));

  const port = app.get(ConfigService).get<number>('PORT')!;
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`TopCorner API listening on http://localhost:${port} (docs at /docs)`);
}

void bootstrap();
