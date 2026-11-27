import assert from 'node:assert/strict';
import test from 'node:test';
import { browser, status } from './helpers/trpc';

test('도시별 날씨의 기본값, 좌표, 캐시와 5일 예보를 검증한다', async () => {
  const { weather } = browser().client;
  const current = (cityId?: string) => weather.current.query({ cityId });
  const defaultWeather = await current();
  assert.equal(defaultWeather.cityId, '41110');
  assert.equal(defaultWeather.cityName, '수원시');
  for (const cityId of ['41110', '41390', '41820']) {
    const data = await current(cityId);
    assert.equal(data.cityId, cityId);
    assert.ok(Number.isFinite(data.current.temperature));
    assert.ok(
      ['sun', 'cloud-sun', 'cloud', 'rain', 'snow', 'wind'].includes(
        data.current.icon,
      ),
    );
    assert.ok(data.coordinates.lat >= 36.8 && data.coordinates.lat <= 38.4);
    assert.ok(data.coordinates.lng >= 126.3 && data.coordinates.lng <= 128);
    assert.ok(['live', 'demo'].includes(data.mode));
    if (process.env.EXPECT_LIVE_WEATHER === 'true')
      assert.equal(data.mode, 'live');
    assert.equal(
      Date.parse(data.expiresAt) - Date.parse(data.fetchedAt),
      600000,
    );
    const repeated = await Promise.all([current(cityId), current(cityId)]);
    assert.ok(repeated.every((item) => item.fetchedAt === data.fetchedAt));
    console.log(
      `${data.cityName}: ${data.mode}, ${data.current.temperature}°C, ${data.current.condition}, ${data.observedAt}`,
    );
  }
  for (const cityId of ['', '11110', '99999', '수원시']) {
    await assert.rejects(current(cityId), status(400));
  }
  await assert.rejects(
    weather.forecast.query({ region: '없는지역' }),
    status(400),
  );
  for (const city of ['수원시', '시흥시', '가평군']) {
    const forecast = await weather.forecast.query({ region: city });
    assert.equal(forecast.region, city);
    assert.equal(forecast.daily.length, 5);
    assert.ok(forecast.recommendedPlaceIds.length > 0);
    if (process.env.EXPECT_LIVE_WEATHER === 'true')
      assert.equal(forecast.mode, 'live');
  }
});
