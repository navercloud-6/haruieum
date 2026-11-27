import assert from 'node:assert/strict';
import { createTRPCClient, httpLink, TRPCClientError } from '@trpc/client';
import type { AppRouter } from '../../lib/adapters/trpc';

export const origin = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100';
export const url = `${origin}/api/trpc`;

export function browser(cookie = '', source = origin) {
  const client = createTRPCClient<AppRouter>({
    links: [
      httpLink({
        url,
        headers: () => ({ origin: source, cookie }),
        async fetch(input, init) {
          const response = await fetch(input, init);
          assert.equal(response.headers.get('cache-control'), 'no-store');
          const session = response.headers
            .getSetCookie()
            .find((c) => c.startsWith('tourpass-session='));
          if (session) {
            assert.match(session, /HttpOnly/i);
            cookie = session.split(';')[0];
          }
          return response;
        },
      }),
    ],
  });
  return { client, cookie: () => cookie };
}
export const status = (expected: number) => (error: unknown) => {
  assert.ok(error instanceof TRPCClientError);
  assert.equal(error.data?.httpStatus, expected, error.message);
  assert.equal(error.data?.stack, undefined);
  return true;
};
