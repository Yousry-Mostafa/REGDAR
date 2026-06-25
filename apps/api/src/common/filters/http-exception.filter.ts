import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import * as Sentry from '@sentry/nestjs';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    if (status >= 500) {
      Sentry.captureException(exception);
    }

    let message: string | string[] = 'Internal server error';
    let code = 'INTERNAL_SERVER_ERROR';

    if (exception instanceof HttpException) {
      const resBody = exception.getResponse() as any;
      if (typeof resBody === 'object' && resBody !== null) {
        message = resBody.message || exception.message;
        code = resBody.error
          ? resBody.error.replace(/\s+/g, '_').toUpperCase()
          : 'BAD_REQUEST';
      } else {
        message = exception.message;
      }

      if (Array.isArray(message)) {
        message = message.join(', ');
      }
    } else if (exception instanceof Error) {
      message = exception.message;
    }

    if (status === HttpStatus.NOT_FOUND) {
      code = 'NOT_FOUND';
    } else if (status === HttpStatus.UNAUTHORIZED) {
      code = 'UNAUTHORIZED';
    } else if (status === HttpStatus.FORBIDDEN) {
      code = 'FORBIDDEN';
    }

    response.status(status).json({
      success: false,
      error: {
        code,
        message:
          typeof message === 'string' ? message : JSON.stringify(message),
        statusCode: status,
      },
      timestamp: new Date().toISOString(),
    });
  }
}
