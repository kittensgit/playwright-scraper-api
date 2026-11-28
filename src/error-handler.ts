import { STATUS_CODES } from 'node:http';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { AppError, type ErrorDetail } from './errors.js';

export function errorHandler(error: FastifyError, request: FastifyRequest, reply: FastifyReply) {
  if (hasZodFastifySchemaValidationErrors(error)) {
    return sendError(
      reply,
      400,
      'Request validation failed',
      error.validation.map((issue) => ({
        path: toDotPath(issue.instancePath),
        message: issue.message ?? 'Invalid value',
      })),
    );
  }

  if (error instanceof AppError) {
    if (error.statusCode >= 500) {
      request.log.warn({ err: error }, error.message);
    }
    if (error.headers) {
      reply.headers(error.headers);
    }
    return sendError(reply, error.statusCode, error.message, error.details);
  }

  const statusCode = error.statusCode ?? 500;
  if (statusCode >= 400 && statusCode < 500) {
    return sendError(reply, statusCode, error.message);
  }

  request.log.error(error, 'unhandled error');
  return sendError(reply, 500, 'Something went wrong');
}

function sendError(reply: FastifyReply, statusCode: number, message: string, details?: ErrorDetail[]) {
  return reply.code(statusCode).send({
    statusCode,
    error: STATUS_CODES[statusCode] ?? 'Error',
    message,
    ...(details && { details }),
  });
}

function toDotPath(instancePath: string): string {
  return instancePath.split('/').filter(Boolean).join('.');
}
