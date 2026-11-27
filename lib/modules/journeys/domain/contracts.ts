import { z } from 'zod';
import { placeIdSchema } from '../../catalog/public';
export const journeyInput = z.object({
  name: z.string().trim().min(1).max(60),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(
      (v) =>
        !Number.isNaN(Date.parse(v)) &&
        new Date(v).toISOString().slice(0, 10) === v,
    ),
  event: z
    .object({
      location: z.string().trim().min(1).max(200),
      origin: z.literal('poster'),
    })
    .optional(),
  placeIds: z
    .array(placeIdSchema)
    .min(1)
    .max(8)
    .refine((v) => new Set(v).size === v.length),
});
export const recordInput = z.object({
  journeyId: z.string().uuid(),
  placeId: placeIdSchema,
  rating: z.number().int().min(1).max(5),
  note: z.string().trim().max(500),
});
export type Journey = z.infer<typeof journeyInput> & {
  id: string;
  createdAt: string;
  revision?: string;
  records: Record<string, { rating: number; note: string }>;
};
