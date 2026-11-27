import assert from 'node:assert/strict';
import { createORPCClient, ORPCError } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import type { RouterClient } from '@orpc/server';
import type { AppRouter } from '../../lib/adapters/orpc';
import { rpcMethod } from '../../lib/adapters/orpc-client';

export const origin = process.env.TEST_BASE_URL || 'http://127.0.0.1:3100';
export const url = `${origin}/api/rpc`;

export function browser(cookie = '', source = origin) {
  const client: RouterClient<AppRouter> = createORPCClient(
    new RPCLink({
      method: rpcMethod,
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
  );
  return { client, cookie: () => cookie };
}
export const status = (expected: number) => (error: unknown) => {
  assert.ok(error instanceof ORPCError);
  assert.equal(error.status, expected, error.message);
  assert.equal(error.data, undefined);
  return true;
};
