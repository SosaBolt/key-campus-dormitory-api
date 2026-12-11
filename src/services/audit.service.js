import { prisma } from '../config/prisma.js';

export async function recordAudit({ actorId, action, entity, entityId = null, details = undefined }) {
  try {
    await prisma.auditLog.create({
      data: { actorId, action, entity, entityId, ...(details ? { details } : {}) },
    });
  } catch (error) {
    console.error('Не удалось записать действие в журнал аудита:', error.message);
  }
}

export const auditService = {
  list() {
    return prisma.auditLog.findMany({
      take: 100,
      orderBy: { createdAt: 'desc' },
      include: { actor: { select: { id: true, fullName: true, email: true, role: true } } },
    });
  },
};
