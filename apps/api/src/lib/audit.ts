import { AuditLog } from '../db/models';

export function audit(
  actorId: string | null,
  action: string,
  target?: string,
  meta?: Record<string, unknown>,
) {
  return AuditLog.create({ actorId, action, target, meta }).catch(() => undefined);
}
