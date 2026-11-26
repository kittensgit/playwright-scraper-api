import { STATUS_CODES } from 'node:http';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';

/**
 * Single place that turns any thrown error into an HTTP response,
 * so every error from the API has the same shape:
 *
 *   { statusCode, error, message, details? }
 */
export function errorHandler(error: FastifyError, request: FastifyRequest, reply: FastifyReply) {
  // 400 — the request did not match its Zod schema.
  if (hasZodFastifySchemaValidationErrors(error)) {
    return reply.code(400).send({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Request validation failed',
      details: error.validation.map((issue) => ({
        path: toDotPath(issue.instancePath),
        message: issue.message,
      })),
    });
  }

  // Other client errors raised by Fastify itself (malformed JSON, body too large, ...).
  const statusCode = error.statusCode ?? 500;
  if (statusCode >= 400 && statusCode < 500) {
    return reply.code(statusCode).send({
      statusCode,
      error: STATUS_CODES[statusCode] ?? 'Error',
      message: error.message,
    });
  }

  // Anything else is our bug: log the details, but never leak them to the client.
  request.log.error(error, 'unhandled error');
  return reply.code(500).send({
    statusCode: 500,
    error: 'Internal Server Error',
    message: 'Something went wrong',
  });
}

/** "/items/fields/title/type" → "items.fields.title.type" */
function toDotPath(instancePath: string): string {
  return instancePath.split('/').filter(Boolean).join('.');
}
