import { ORPCError } from '@orpc/server';
import { RPCHandler } from '@orpc/server/fetch';
import { checkOrigin, jsonBody, noStoreJson } from '@/lib/adapters/http';
import { appRouter, rpcError } from '@/lib/adapters/orpc';

export const runtime = 'nodejs';
const prefix = '/api/rpc';
const handler = new RPCHandler<{ raw: Request }>(appRouter, {
  interceptors: [
    async (options) => {
      const { request, context, next } = options;
      if (request.method !== 'POST') return next();
      try {
        checkOrigin(context.raw);
        const assistant = request.url.pathname.startsWith(
          `${prefix}/assistant/`,
        );
        const body = await jsonBody(context.raw, assistant ? 16000 : 8192);
        return next({
          ...options,
          request: { ...request, body: async () => body },
        });
      } catch (error) {
        throw rpcError(error);
      }
    },
  ],
});

async function handle(request: Request) {
  const { response } = await handler.handle(request, {
    prefix,
    context: { raw: request },
  });
  if (!response)
    return noStoreJson({ json: new ORPCError('NOT_FOUND').toJSON() }, 404);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export { handle as GET, handle as POST };
