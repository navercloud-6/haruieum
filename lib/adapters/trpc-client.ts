import { createTRPCClient, httpLink } from '@trpc/client';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from './trpc';

export type Outputs = inferRouterOutputs<AppRouter>;
export const rpc = createTRPCClient<AppRouter>({
  links: [httpLink({ url: '/api/trpc' })],
});

export async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || '요청을 처리하지 못했습니다.');
  }
  return response;
}
