import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import type { InferRouterOutputs, RouterClient } from '@orpc/server';
import { createTanstackQueryUtils } from '@orpc/tanstack-query';
import type { AppRouter } from './orpc';

export type Outputs = InferRouterOutputs<AppRouter>;
const queries = new Set([
  'session/status',
  'journeys/list',
  'journeys/hasPhoto',
  'weather/forecast',
  'weather/current',
  'restaurants',
  'alerts',
]);
export function rpcMethod(_: unknown, path: readonly string[]) {
  return queries.has(path.join('/')) ? ('GET' as const) : ('POST' as const);
}
export const rpc: RouterClient<AppRouter> = createORPCClient(
  new RPCLink({
    url: () => new URL('/api/rpc', window.location.origin),
    method: rpcMethod,
  }),
);
export const orpc = createTanstackQueryUtils(rpc);

export async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || '요청을 처리하지 못했습니다.');
  }
  return response;
}
