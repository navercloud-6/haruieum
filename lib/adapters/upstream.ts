import { ApplicationError } from '../kernel/errors';

export async function fetchUpstream(
  url: string,
  init: RequestInit = {},
  timeoutMs = 30000,
) {
  return fetch(url, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
    cache: 'no-store',
    redirect: 'error',
  });
}

export async function upstream(url: string, init: RequestInit) {
  let response: Response;
  try {
    response = await fetchUpstream(url, init);
  } catch {
    throw new ApplicationError(
      'UPSTREAM_TIMEOUT',
      'NAVER Cloud 연결이 지연되었습니다. 잠시 후 다시 시도해 주세요.',
    );
  }
  if (!response.ok)
    throw new ApplicationError(
      'UPSTREAM_INVALID',
      'NAVER Cloud 호출이 실패했습니다. API 설정과 사용 한도를 확인해 주세요.',
    );
  return response;
}
