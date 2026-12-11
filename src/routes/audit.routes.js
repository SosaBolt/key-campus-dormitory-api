import { Router } from 'express';
import { list } from '../controllers/audit.controller.js';
import { wrap } from '../controllers/wrap.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));
router.get('/', wrap(list));
export default router;
