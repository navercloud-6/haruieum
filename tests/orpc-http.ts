// AI 키 없이 테스트 전용 DB를 쓰는 로컬 Next.js 서버에서만 실행한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { places } from '../lib/modules/catalog/domain/catalog';
import { browser, origin, status, url } from './helpers/orpc';

test('oRPC는 세션, Origin, 입력 형식, 본문 크기와 배치 제한을 검사한다', async () => {
  const { client } = browser();
  await assert.rejects(client.journeys.list(), status(401));
  await assert.rejects(
    browser('', 'https://foreign.invalid').client.session.start(),
    status(403),
  );
  await assert.rejects(
    client.weather.current({ cityId: '99999' }),
    status(400),
  );
  await assert.rejects(
    client.recommend({ prompt: '가'.repeat(3000) }),
    status(413),
  );
  await assert.rejects(
    client.assistant.guide({ question: '가'.repeat(5400) }),
    status(413),
  );
  const plain = await fetch(`${url}/session/start`, {
    method: 'POST',
    headers: { origin },
    body: '{}',
  });
  assert.equal(plain.status, 415);
  const batch = await fetch(`${url}/session/status,journeys/list?batch=1`);
  assert.equal(batch.status, 404);
  assert.equal((await fetch(`${url}/session/logout`)).status, 405);
});

test('oRPC 여행 저장·편집·기록은 소유권과 리비전을 검사하고 로그아웃 시 세션을 교체한다', async () => {
  const { client, cookie } = browser();
  const other = browser().client;
  await client.session.start();
  await other.session.start();
  assert.ok(cookie());
  assert.equal((await client.session.status()).authenticated, false);
  const placeId = 'PLACE_REAL_001';
  const saved = await client.journeys.save({
    name: '경기 여행',
    date: '2026-12-25',
    placeIds: [placeId, 'PLACE_REAL_003'],
  });
  const journeyId = saved.id;
  const visit = { journeyId, placeId, rating: 4, note: '다시 오기' };
  assert.deepEqual(await other.journeys.list(), []);
  await assert.rejects(other.journeys.record(visit), status(404));
  await assert.rejects(
    client.journeys.record({ ...visit, rating: 6 }),
    status(400),
  );
  assert.equal(await client.journeys.hasPhoto({ journeyId, placeId }), false);
  await assert.rejects(
    client.assistant.diary({ journeyId, placeId }),
    status(404),
  );
  const preview = await client.assistant.edit({
    journeyId,
    prompt: '순서 반대로',
  });
  const change = { journeyId, ...preview };
  await assert.rejects(other.assistant.apply(change), status(404));
  const { journey } = await client.assistant.apply(change);
  assert.deepEqual(journey.placeIds, [...saved.placeIds].reverse());
  await assert.rejects(client.assistant.apply(change), status(409));
  await client.journeys.record(visit);
  const [item] = await client.journeys.list();
  assert.equal(item.records[placeId].note, visit.note);
  await assert.rejects(
    browser(cookie(), 'https://foreign.invalid').client.session.logout(),
    status(403),
  );
  assert.equal((await client.journeys.list()).length, 1);
  const previous = cookie();
  await client.session.logout();
  assert.notEqual(cookie(), previous);
  await assert.rejects(browser(previous).client.journeys.list(), status(401));
  assert.deepEqual(await client.journeys.list(), []);
});

test('oRPC 지역 조회·추천·안내는 선택 지역과 데모 모드를 유지한다', async () => {
  const { client } = browser();
  const region = '수원시';
  const place = places.find((p) => p.cityId === '41110');
  assert.ok(place);
  assert.equal((await client.weather.forecast({ region })).region, region);
  assert.equal(
    (await client.weather.current({ cityId: place.cityId })).cityId,
    place.cityId,
  );
  assert.equal((await client.alerts({ region })).region, region);
  assert.equal((await client.restaurants({ region })).region, region);
  await client.session.start();
  const result = await client.recommend({ prompt: place.name, region });
  assert.equal(result.mode, 'demo');
  assert.ok(result.stops.some((s) => s.placeId === place.id));
  assert.ok(result.stops.length <= 3);
  assert.ok(
    result.stops.every(
      (stop) => places.find((p) => p.id === stop.placeId)?.region === region,
    ),
  );
  const first = places.find((p) => p.id === 'PLACE_REAL_001');
  assert.ok(first);
  await assert.rejects(
    client.recommend({ prompt: first.name, region }),
    (error) =>
      status(400)(error) &&
      error instanceof Error &&
      /조건에 맞는 장소가 없/.test(error.message),
  );
  const event = { origin: 'poster' as const, location: '수원 행사' };
  const saved = await client.journeys.save({
    name: place.name,
    date: '2026-12-25',
    placeIds: [place.id],
    event,
  });
  const [stored] = await client.journeys.list();
  assert.equal(stored.id, saved.id);
  assert.deepEqual(stored.event, event);
  assert.deepEqual(stored.placeIds, [place.id]);
  const guide = await client.assistant.guide({
    question: place.name,
    placeId: place.id,
  });
  assert.ok(guide.sources.some((s) => s.id === place.id));
  assert.equal(
    (await client.assistant.briefing({ region, lang: 'ko' })).region,
    region,
  );
  await assert.rejects(
    client.assistant.translate({ placeId: place.id, target: 'en' }),
    status(503),
  );
});
