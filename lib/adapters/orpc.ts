import { ORPCError, os } from '@orpc/server';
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
} as const satisfies Record<ErrorCode, string>;

export function rpcError(cause: unknown) {
  if (cause instanceof ApplicationError)
    return new ORPCError(codes[cause.code], { message: cause.message, cause });
  if (
    isZodError(cause) ||
    (cause instanceof ORPCError && cause.code === 'BAD_REQUEST')
  )
    return new ORPCError('BAD_REQUEST', {
      message: '입력 항목과 길이를 확인해 주세요.',
      cause,
    });
  return new ORPCError('INTERNAL_SERVER_ERROR', {
    message: '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.',
    cause,
  });
}

const procedure = os.use(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    throw rpcError(error);
  }
});
const query = procedure.route({ method: 'GET' });
const owned = procedure.use(async ({ next }) =>
  next({ context: { owner: await session() } }),
);
const assistant = operations.assistant;

export const appRouter = {
  session: {
    start: procedure.handler(async () => {
      await session(true);
      return { ok: true };
    }),
    status: query.handler(() => sessionStatus()),
    logout: procedure.handler(() => logout()),
  },
  journeys: {
    list: owned
      .route({ method: 'GET' })
      .handler(({ context }) => journeys(context.owner)),
    save: owned
      .input(journeyInput)
      .handler(({ context, input }) => operations.save(context.owner, input)),
    record: owned
      .input(recordInput)
      .handler(({ context, input }) => saveRecord(context.owner, input)),
    hasPhoto: owned
      .route({ method: 'GET' })
      .input(z.object({ journeyId: z.string().uuid(), placeId: placeIdSchema }))
      .handler(({ context, input }) =>
        hasPhoto(context.owner, input.journeyId, input.placeId),
      ),
  },
  recommend: owned
    .input(recommendationInput)
    .handler(({ context, input }) =>
      operations.recommendation(context.owner, input),
    ),
  weather: {
    forecast: query
      .input(weatherQuerySchema)
      .handler(({ input }) => fetchWeather(input.region)),
    current: query
      .input(cityWeatherQuerySchema)
      .handler(({ input }) => fetchCityWeather(input.cityId)),
  },
  restaurants: query
    .input(weatherQuerySchema)
    .handler(({ input }) => fetchRestaurants(input.region)),
  alerts: query
    .input(weatherQuerySchema)
    .handler(({ input }) => fetchAlerts(input.region)),
  assistant: {
    guide: owned
      .input(assistantRequests.guide)
      .handler(({ context, input }) => assistant.guide(context.owner, input)),
    edit: owned
      .input(assistantRequests.edit)
      .handler(({ context, input }) => assistant.edit(context.owner, input)),
    apply: owned
      .input(assistantRequests.apply)
      .handler(({ context, input }) => assistant.apply(context.owner, input)),
    translate: owned
      .input(assistantRequests.translate)
      .handler(({ context, input }) =>
        assistant.translate(context.owner, input),
      ),
    briefing: owned
      .input(assistantRequests.briefing)
      .handler(({ context, input }) =>
        assistant.briefing(context.owner, input),
      ),
    diary: owned
      .input(assistantRequests.diary)
      .handler(({ context, input }) => assistant.diary(context.owner, input)),
  },
};
export type AppRouter = typeof appRouter;
