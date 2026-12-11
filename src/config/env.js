import 'dotenv/config'; import { z } from 'zod';
const s=z.object({DATABASE_URL:z.string().url(),JWT_SECRET:z.string().min(32),JWT_EXPIRES_IN:z.string().default('1h'),PORT:z.coerce.number().int().positive().default(3000),CORS_ORIGIN:z.string().default('*'),SEED_ADMIN_EMAIL:z.string().email().optional(),SEED_ADMIN_PASSWORD:z.string().min(12).optional()});
const p=s.safeParse(process.env); if(!p.success){console.error('Ошибка конфигурации:',p.error.issues);process.exit(1)} export const env=p.data;
