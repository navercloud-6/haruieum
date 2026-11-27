import assert from 'node:assert/strict';
import test from 'node:test';
import { cookieOptions } from '../lib/adapters/http';
import config from '../next.config.mjs';

test('HTTPS에서는 설정과 관계없이 세션과 OAuth 쿠키를 보호한다', (t) => {
  const original = process.env;
  t.after(() => {
    process.env = original;
  });
  process.env = {
    ...original,
    APP_ORIGIN: 'https://example.org',
    COOKIE_SECURE: 'false',
  };
  for (const age of [undefined, 600, 0]) {
    assert.equal(cookieOptions(age).secure, true);
  }
  process.env.APP_ORIGIN = 'http://localhost:3000';
  assert.equal(cookieOptions().secure, false);
  process.env.COOKIE_SECURE = 'true';
  assert.equal(cookieOptions().secure, true);
});

test('전역 CSP는 기준 URL 변경과 프레임 삽입을 막고 네이버 로그인을 허용한다', async () => {
  const global = (await config.headers()).find(
    (rule) => rule.source === '/:path*',
  );
  assert.equal(
    global?.headers.find((header) => header.key === 'Content-Security-Policy')
      ?.value,
    "base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self' https://nid.naver.com",
  );
});
