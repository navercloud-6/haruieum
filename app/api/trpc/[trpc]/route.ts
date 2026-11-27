import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { checkOrigin, readBody, toResponseBytes } from '@/lib/adapters/http';
import { appRouter, rpcError } from '@/lib/adapters/trpc';
import { ApplicationError } from '@/lib/kernel/errors';

export const runtime = 'nodejs';
const endpoint = '/api/trpc';

async function handle(request: Request) {
  // tRPC가 본문을 파싱하기 전에 실제 수신한 바이트 수와 출처를 검사한다.
  let body: Uint8Array<ArrayBuffer> | undefined;
  let failure: Error | undefined;
  if (request.method === 'POST') {
    try {
      checkOrigin(request);
      if (
        request.headers
          .get('content-type')
          ?.split(';')[0]
          .trim()
          .toLowerCase() !== 'application/json'
      )
        throw new ApplicationError(
          'UNSUPPORTED_MEDIA',
          'JSON 요청이 필요합니다.',
        );
      if (request.body) {
        const assistant = new URL(request.url).pathname.startsWith(
          `${endpoint}/assistant.`,
        );
        body = toResponseBytes(
          await readBody(request, assistant ? 16000 : 8192, {
            missing: '입력이 필요합니다.',
            tooLarge: '입력 내용이 너무 깁니다.',
          }),
        );
      }
    } catch (error) {
      failure = rpcError(error);
    }
  }
  const headers = new Headers(request.headers);
  headers.set('content-type', 'application/json');
  return fetchRequestHandler({
    endpoint,
    router: appRouter,
    req: new Request(request.url, {
      method: request.method,
      headers,
      body,
      signal: request.signal,
    }),
    allowBatching: false,
    createContext() {
      if (failure) throw failure;
      return {};
    },
    responseMeta: () => ({
      headers: new Headers({ 'Cache-Control': 'no-store' }),
    }),
  });
}

export { handle as GET, handle as POST };
