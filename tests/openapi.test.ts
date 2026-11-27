import assert from 'node:assert/strict';
import test from 'node:test';
import { GET as docs } from '../app/docs/route';
import { GET as openapi } from '../app/openapi.json/route';

test('Scalar 문서는 oRPC의 GET 쿼리와 POST 본문을 구분한다', async () => {
  const html = await docs().text();
  assert.ok(html.includes('@scalar/api-reference@1.89.0'));
  assert.ok(html.includes('/openapi.json'));
  const { paths } = await openapi().json();
  const [data] = paths['/api/rpc/weather/current'].get.parameters;
  assert.equal(data.name, 'data');
  assert.equal(data.in, 'query');
  assert.ok(
    data.content['application/json'].schema.properties.json.properties.cityId,
  );
  const body = paths['/api/rpc/recommend'].post.requestBody;
  assert.deepEqual(body.content['application/json'].schema.required, ['json']);
  assert.ok(paths['/api/rpc/session/start'].post.requestBody.required);
});
