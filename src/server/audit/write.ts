import type { Prisma } from "@prisma/client";

export function writeAuditEvent(
  tx: Prisma.TransactionClient,
  input: {
    entityType: string;
    entityId: string;
    action: string;
    actorId: string;
    beforeData?: Prisma.InputJsonValue;
    afterData?: Prisma.InputJsonValue;
    reason?: string;
  },
) {
  return tx.auditEvent.create({ data: input });
}
