import type { FastifyReply } from 'fastify';
import { ERROR_CODES } from '../shared/errorCodes';
import type { OpError } from '../shared/picking';

export function sendOpError(reply: FastifyReply, error: OpError): FastifyReply {
  return reply.code(error.status).send({
    error: { code: error.code, message: error.message, details: error.details },
  });
}

export function sendNotFound(reply: FastifyReply, message: string): FastifyReply {
  return reply.code(404).send({
    error: { code: ERROR_CODES.E_NOT_FOUND, message, details: {} },
  });
}