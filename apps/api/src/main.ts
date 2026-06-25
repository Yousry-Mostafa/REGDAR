import { otelSDK } from './common/telemetry';
otelSDK.start();
console.log('OpenTelemetry SDK started successfully.');

import * as Sentry from '@sentry/nestjs';
const sentryDsn = process.env.SENTRY_DSN;
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: process.env.NODE_ENV || 'development',
    tracesSampleRate: 1.0,
  });
  console.log('Sentry SDK initialized successfully.');
} else {
  console.warn(
    '[WARNING] SENTRY_DSN is not configured. Sentry error monitoring is DISABLED.',
  );
}

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import helmet from 'helmet';

async function bootstrap() {
  console.log('--- BOOTSTRAP DATABASE_URL:', process.env.DATABASE_URL);
  const app = await NestFactory.create(AppModule, {
    rawBody: true, // Retains raw body for Clerk webhooks signature verification
  });

  app.setGlobalPrefix('api/v1', {
    exclude: ['health', 'health/(.*)'],
  });

  app.use(helmet());

  app.enableCors({
    origin:
      process.env.NODE_ENV === 'production'
        ? [/\.regdar\.com$/]
        : ['http://localhost:3000', 'http://127.0.0.1:3000'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());

  const port = process.env.PORT || 3001;
  await app.listen(port);
  console.log(`Application is running on: http://localhost:${port}`);
}
void bootstrap();
