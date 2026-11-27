// AI 키 없이 테스트 전용 DB를 쓰는 로컬 Next.js 서버에서만 실행한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { places } from '../lib/modules/catalog/domain/catalog';
import { browser, origin, status, url } from './helpers/trpc';

test('tRPC는 세션, Origin, 입력 형식, 본문 크기와 배치 제한을 검사한다', async () => {
  const { client } = browser();
  await assert.rejects(client.journeys.list.query(), status(401));
  await assert.rejects(
    browser('', 'https://foreign.invalid').client.session.start.mutate(),
    status(403),
  );
  await assert.rejects(
    client.weather.current.query({ cityId: '99999' }),
    status(400),
  );
  await assert.rejects(
    client.recommend.mutate({ prompt: '가'.repeat(3000) }),
    status(413),
  );
  await assert.rejects(
    client.assistant.guide.mutate({ question: '가'.repeat(5400) }),
    status(413),
  );
  const plain = await fetch(`${url}/session.start`, {
    method: 'POST',
    headers: { origin },
    body: '{}',
  });
  assert.equal(plain.status, 415);
  const batch = await fetch(`${url}/session.status,journeys.list?batch=1`);
  assert.equal(batch.status, 400);
  assert.equal((await fetch(`${url}/session.logout`)).status, 405);
});

test('tRPC 여행 저장·편집·기록은 소유권과 리비전을 검사하고 로그아웃 시 세션을 교체한다', async () => {
  const { client, cookie } = browser();
  const other = browser().client;
  await client.session.start.mutate();
  await other.session.start.mutate();
  assert.ok(cookie());
  assert.equal((await client.session.status.query()).authenticated, false);
  const placeId = 'PLACE_REAL_001';
  const saved = await client.journeys.save.mutate({
    name: '경기 여행',
    date: '2026-12-25',
    placeIds: [placeId, 'PLACE_REAL_003'],
  });
  const journeyId = saved.id;
  const visit = { journeyId, placeId, rating: 4, note: '다시 오기' };
  assert.deepEqual(await other.journeys.list.query(), []);
  await assert.rejects(other.journeys.record.mutate(visit), status(404));
  await assert.rejects(
    client.journeys.record.mutate({ ...visit, rating: 6 }),
    status(400),
  );
  assert.equal(
    await client.journeys.hasPhoto.query({ journeyId, placeId }),
    false,
  );
  await assert.rejects(
    client.assistant.diary.mutate({ journeyId, placeId }),
    status(404),
  );
  const preview = await client.assistant.edit.mutate({
    journeyId,
    prompt: '순서 반대로',
  });
  const change = { journeyId, ...preview };
  await assert.rejects(other.assistant.apply.mutate(change), status(404));
  const { journey } = await client.assistant.apply.mutate(change);
  assert.deepEqual(journey.placeIds, [...saved.placeIds].reverse());
  await assert.rejects(client.assistant.apply.mutate(change), status(409));
  await client.journeys.record.mutate(visit);
  const [item] = await client.journeys.list.query();
  assert.equal(item.records[placeId].note, visit.note);
  await assert.rejects(
    browser(cookie(), 'https://foreign.invalid').client.session.logout.mutate(),
    status(403),
  );
  assert.equal((await client.journeys.list.query()).length, 1);
  const previous = cookie();
  await client.session.logout.mutate();
  assert.notEqual(cookie(), previous);
  await assert.rejects(
    browser(previous).client.journeys.list.query(),
    status(401),
  );
  assert.deepEqual(await client.journeys.list.query(), []);
});

test('tRPC 지역 조회·추천·안내는 선택 지역과 데모 모드를 유지한다', async () => {
  const { client } = browser();
  const region = '수원시';
  const place = places.find((p) => p.cityId === '41110');
  assert.ok(place);
  assert.equal(
    (await client.weather.forecast.query({ region })).region,
    region,
  );
  assert.equal(
    (await client.weather.current.query({ cityId: place.cityId })).cityId,
    place.cityId,
  );
  assert.equal((await client.alerts.query({ region })).region, region);
  assert.equal((await client.restaurants.query({ region })).region, region);
  await client.session.start.mutate();
  const result = await client.recommend.mutate({ prompt: place.name, region });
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
    client.recommend.mutate({ prompt: first.name, region }),
    (error) =>
      status(400)(error) &&
      error instanceof Error &&
      /조건에 맞는 장소가 없/.test(error.message),
  );
  const event = { origin: 'poster' as const, location: '수원 행사' };
  const saved = await client.journeys.save.mutate({
    name: place.name,
    date: '2026-12-25',
    placeIds: [place.id],
    event,
  });
  const [stored] = await client.journeys.list.query();
  assert.equal(stored.id, saved.id);
  assert.deepEqual(stored.event, event);
  assert.deepEqual(stored.placeIds, [place.id]);
  const guide = await client.assistant.guide.mutate({
    question: place.name,
    placeId: place.id,
  });
  assert.ok(guide.sources.some((s) => s.id === place.id));
  assert.equal(
    (await client.assistant.briefing.mutate({ region, lang: 'ko' })).region,
    region,
  );
  await assert.rejects(
    client.assistant.translate.mutate({ placeId: place.id, target: 'en' }),
    status(503),
  );
});
