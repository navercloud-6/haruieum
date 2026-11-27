import assert from 'node:assert/strict';
import test from 'node:test';
import { browser, origin as base, status } from './helpers/trpc';
async function call(
  path: string,
  method = 'GET',
  cookie?: string,
  origin = base,
) {
  return fetch(base + path, {
    method,
    redirect: 'manual',
    headers: { origin, ...(cookie ? { cookie } : {}) },
  });
}
const cookie = (response: Response, name: string) =>
  response.headers
    .getSetCookie()
    .find((value) => value.startsWith(`${name}=`))
    ?.split(';')[0];
test('네이버 로그인 리다이렉트와 취소, state 재사용, 세션 폐기를 검증한다', async () => {
  assert.deepEqual(await browser().client.session.status.query(), {
    enabled: true,
    authenticated: false,
  });
  assert.equal((await call('/api/auth/naver', 'GET')).status, 405);
  assert.equal(
    (
      await call(
        '/api/auth/naver',
        'POST',
        undefined,
        'https://foreign.invalid',
      )
    ).status,
    403,
  );
  const begin = await call('/api/auth/naver', 'POST');
  assert.equal(begin.status, 303);
  assert.equal(begin.headers.get('cache-control'), 'no-store');
  const url = new URL(begin.headers.get('location') ?? '');
  assert.equal(url.origin, 'https://nid.naver.com');
  assert.equal(
    url.searchParams.get('redirect_uri'),
    `${base}/api/auth/naver/callback`,
  );
  const state = url.searchParams.get('state');
  assert.ok(state);
  assert.match(state, /^[a-f0-9]{64}$/);
  const session = cookie(begin, 'tourpass-session');
  const oauth = cookie(begin, 'tourpass-oauth-state');
  assert.ok(session && oauth);
  for (const value of begin.headers.getSetCookie()) {
    assert.match(value, /HttpOnly/i);
    assert.match(value, /SameSite=Lax/i);
  }
  const invalid = await call(
    '/api/auth/naver/callback?state=invalid&code=unused',
    'GET',
    `${session}; ${oauth}`,
  );
  assert.equal(invalid.status, 303);
  assert.equal(invalid.headers.get('location'), `${base}/?login=failed`);
  assert.match(
    cookie(invalid, 'tourpass-oauth-state') ?? '',
    /^tourpass-oauth-state=$/,
  );
  const denied = await call(
    '/api/auth/naver/callback?' +
      new URLSearchParams({ state, error: 'access_denied' }),
    'GET',
    `${session}; ${oauth}`,
  );
  assert.equal(denied.headers.get('location'), `${base}/?login=cancelled`);
  assert.equal(denied.headers.get('referrer-policy'), 'no-referrer');
  const replay = await call(
    '/api/auth/naver/callback?' +
      new URLSearchParams({ state, code: 'unused' }),
    'GET',
    `${session}; ${oauth}`,
  );
  assert.equal(replay.headers.get('location'), `${base}/?login=failed`);
  const user = browser(session);
  assert.deepEqual(await user.client.journeys.list.query(), []);
  await user.client.session.logout.mutate();
  assert.notEqual(user.cookie(), session);
  await assert.rejects(
    browser(session).client.journeys.list.query(),
    status(401),
  );
  assert.deepEqual(await user.client.journeys.list.query(), []);
});
