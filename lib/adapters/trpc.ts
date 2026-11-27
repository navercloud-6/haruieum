import { initTRPC, type TRPC_ERROR_CODE_KEY, TRPCError } from '@trpc/server';
import { z } from 'zod';
import { ApplicationError, type ErrorCode } from '@/lib/kernel/errors';
import { assistantRequests } from '@/lib/modules/assistant/public';
import { placeIdSchema } from '@/lib/modules/catalog/public';
import { journeyInput, recordInput } from '@/lib/modules/journeys/public';
import { recommendationInput } from '@/lib/modules/recommendation/public';
import {
  cityWeatherQuerySchema,
  weatherQuerySchema,
} from '@/lib/modules/weather/public';
import {
  fetchAlerts,
  fetchCityWeather,
  fetchRestaurants,
  fetchWeather,
  hasPhoto,
  journeys,
  operations,
  saveRecord,
} from '@/lib/server';
import { isZodError, logout, session, sessionStatus } from './http';

const codes = {
  INVALID_INPUT: 'BAD_REQUEST',
  SESSION_REQUIRED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  UNSUPPORTED_MEDIA: 'UNSUPPORTED_MEDIA_TYPE',
  RATE_LIMIT: 'TOO_MANY_REQUESTS',
  UPSTREAM_INVALID: 'BAD_GATEWAY',
  UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  UPSTREAM_TIMEOUT: 'GATEWAY_TIMEOUT',
} satisfies Record<ErrorCode, TRPC_ERROR_CODE_KEY>;

export function rpcError(cause: unknown) {
  const code =
    cause instanceof ApplicationError
      ? codes[cause.code]
      : isZodError(cause)
        ? 'BAD_REQUEST'
        : 'INTERNAL_SERVER_ERROR';
  return new TRPCError({ code, cause });
}

const t = initTRPC.create({
  errorFormatter({ shape, error }) {
    const message =
      error.cause instanceof ApplicationError
        ? error.cause.message
        : error.code === 'BAD_REQUEST' || error.code === 'PARSE_ERROR'
          ? '입력 항목과 길이를 확인해 주세요.'
          : '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
    return { ...shape, message, data: { ...shape.data, stack: undefined } };
  },
});

const procedure = t.procedure.use(async ({ next }) => {
  const result = await next();
  if (!result.ok && result.error.code === 'INTERNAL_SERVER_ERROR')
    throw rpcError(result.error.cause);
  return result;
});
const owned = procedure.use(async ({ next }) =>
  next({ ctx: { owner: await session() } }),
);
const assistant = operations.assistant;

export const appRouter = t.router({
  session: {
    start: procedure.mutation(async () => {
      await session(true);
      return { ok: true };
    }),
    status: procedure.query(() => sessionStatus()),
    logout: procedure.mutation(() => logout()),
  },
  journeys: {
    list: owned.query(({ ctx }) => journeys(ctx.owner)),
    save: owned
      .input(journeyInput)
      .mutation(({ ctx, input }) => operations.save(ctx.owner, input)),
    record: owned
      .input(recordInput)
      .mutation(({ ctx, input }) => saveRecord(ctx.owner, input)),
    hasPhoto: owned
      .input(z.object({ journeyId: z.string().uuid(), placeId: placeIdSchema }))
      .query(({ ctx, input }) =>
        hasPhoto(ctx.owner, input.journeyId, input.placeId),
      ),
  },
  recommend: owned
    .input(recommendationInput)
    .mutation(({ ctx, input }) => operations.recommendation(ctx.owner, input)),
  weather: {
    forecast: procedure
      .input(weatherQuerySchema)
      .query(({ input }) => fetchWeather(input.region)),
    current: procedure
      .input(cityWeatherQuerySchema)
      .query(({ input }) => fetchCityWeather(input.cityId)),
  },
  restaurants: procedure
    .input(weatherQuerySchema)
    .query(({ input }) => fetchRestaurants(input.region)),
  alerts: procedure
    .input(weatherQuerySchema)
    .query(({ input }) => fetchAlerts(input.region)),
  assistant: {
    guide: owned
      .input(assistantRequests.guide)
      .mutation(({ ctx, input }) => assistant.guide(ctx.owner, input)),
    edit: owned
      .input(assistantRequests.edit)
      .mutation(({ ctx, input }) => assistant.edit(ctx.owner, input)),
    apply: owned
      .input(assistantRequests.apply)
      .mutation(({ ctx, input }) => assistant.apply(ctx.owner, input)),
    translate: owned
      .input(assistantRequests.translate)
      .mutation(({ ctx, input }) => assistant.translate(ctx.owner, input)),
    briefing: owned
      .input(assistantRequests.briefing)
      .mutation(({ ctx, input }) => assistant.briefing(ctx.owner, input)),
    diary: owned
      .input(assistantRequests.diary)
      .mutation(({ ctx, input }) => assistant.diary(ctx.owner, input)),
  },
});
export type AppRouter = typeof appRouter;
