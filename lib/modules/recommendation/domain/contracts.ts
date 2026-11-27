import { z } from 'zod';
import { placeIdSchema } from '../../catalog/public';
export const recommendationInput = z.object({
  prompt: z.string().trim().min(2).max(500),
  region: z.string().max(40).default('전체'),
});
export const RECOMMENDATION_STOP_LIMIT = 3;
export const recommendationOutput = z
  .object({
    title: z.string().min(1).max(80),
    summary: z.string().min(1).max(500),
    stops: z
      .array(
        z.object({
          placeId: placeIdSchema,
          reason: z.string().min(1).max(250),
        }),
      )
      .min(1)
      .max(RECOMMENDATION_STOP_LIMIT),
  })
  .refine(
    (v) => new Set(v.stops.map((s) => s.placeId)).size === v.stops.length,
  );
export type Recommendation = z.infer<typeof recommendationOutput> & {
  mode: 'demo' | 'clova';
  relatedPlaceIds?: string[];
  reranked?: boolean;
};
