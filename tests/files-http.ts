import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { browser, origin, status } from './helpers/trpc';

test('비공개 사진을 저장하고 소유권·여행 편집 보호와 OCR 키 미설정 처리를 확인한다', async () => {
  const { client, cookie } = browser();
  const other = browser();
  await client.session.start.mutate();
  await other.client.session.start.mutate();
  const placeId = 'PLACE_REAL_001';
  const input = {
    name: '사진 검증',
    date: '2026-12-25',
    placeIds: [placeId, 'PLACE_REAL_003'],
  };
  const { id: journeyId } = await client.journeys.save.mutate(input);
  const path = `${origin}/api/photos?journey=${journeyId}&place=${placeId}`;
  const image = await sharp({
    create: { width: 20, height: 20, channels: 3, background: 'blue' },
  })
    .png()
    .toBuffer();
  const upload = (url: string) =>
    fetch(url, {
      method: 'POST',
      headers: { origin, cookie: cookie(), 'content-type': 'image/png' },
      body: new Uint8Array(image),
    });
  const result = await upload(path);
  assert.equal(result.status, 200);
  const { journey } = await result.json();
  assert.equal(
    await client.journeys.hasPhoto.query({ journeyId, placeId }),
    true,
  );
  await assert.rejects(
    other.client.journeys.hasPhoto.query({ journeyId, placeId }),
    status(404),
  );
  const photo = await fetch(path, { headers: { cookie: cookie() } });
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  assert.equal(
    (await fetch(path, { headers: { cookie: other.cookie() } })).status,
    404,
  );
  await assert.rejects(
    client.assistant.apply.mutate({
      journeyId,
      revision: journey.revision,
      proposal: {
        ...input,
        placeIds: ['PLACE_REAL_003'],
        explanation: '사진이 있는 장소 삭제',
      },
    }),
    status(409),
  );
  await assert.rejects(
    client.assistant.diary.mutate({ journeyId, placeId }),
    status(503),
  );
  assert.equal((await upload(`${origin}/api/poster`)).status, 503);
});

test('음성 전송은 출처와 세션, 입력 크기, 음성 종류를 확인한다', async () => {
  const { client, cookie } = browser();
  const send = (data: unknown, source = origin) =>
    fetch(`${origin}/api/audio`, {
      method: 'POST',
      headers: {
        origin: source,
        cookie: cookie(),
        'content-type': 'application/json',
      },
      body: JSON.stringify(data),
    });
  const voice = { action: 'voice', placeId: 'PLACE_REAL_001' };
  assert.equal((await send(voice)).status, 401);
  await client.session.start.mutate();
  assert.equal((await send(voice, 'https://foreign.invalid')).status, 403);
  assert.equal(
    (await send({ action: 'guide', question: '수원시' })).status,
    400,
  );
  assert.equal(
    (await send({ ...voice, padding: '가'.repeat(3000) })).status,
    413,
  );
  for (const input of [
    voice,
    { action: 'briefingVoice', region: '수원시', lang: 'ko' },
  ]) {
    const response = await send(input);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
});
