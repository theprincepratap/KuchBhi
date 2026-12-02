import type { FastifyRequest } from 'fastify';
import type { z } from 'zod';

/** Parse request input with Zod; a failure becomes a 400 with the first issue's message. */
export function parse<T extends z.ZodType>(
  req: FastifyRequest,
  schema: T,
  data: unknown,
): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.length ? `${issue.path.join('.')}: ` : '';
    throw req.server.httpErrors.badRequest(`${where}${issue?.message ?? 'Invalid input'}`);
  }
  return result.data;
}
