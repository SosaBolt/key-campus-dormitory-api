import { auditService } from '../services/audit.service.js';

export const list = async (_req, res) => res.json({ data: await auditService.list() });
