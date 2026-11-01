import { z } from 'zod';

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  db: z.enum(['ok', 'error']),
  postgis: z.string().nullable(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
