import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { IdentityPort } from './kernel/ports';
import { naver } from './adapters/naver';
import { naverMapClientId } from './adapters/naver-map';
import { limits } from './adapters/postgres';
import { createOperations } from './modules/assistant/api';
import { createBriefing } from './modules/briefing/api';
import { naverLogin } from './modules/identity/adapters/naver-login';
import {
  createAuthRepository,
  sessionRepository,
} from './modules/identity/adapters/postgres';
import { createAuth, createSession } from './modules/identity/api';
import {
  journeyRepository,
  transferOwnership,
} from './modules/journeys/adapters/postgres';
import { createJourneys } from './modules/journeys/api';
import { naverSearch } from './modules/restaurants/adapters/naver-search';
import {
  createPlaceReviews,
  createRestaurants,
} from './modules/restaurants/api';
import { kmaAlerts } from './modules/weather/adapters/kma-alerts';
import {
  liveCityWeather,
  liveWeather,
} from './modules/weather/adapters/open-meteo';
import {
  createAlerts,
  createCityWeather,
  createWeather,
} from './modules/weather/api';

export const identity: IdentityPort = {
  id: randomUUID,
  now: Date.now,
  token: () => randomBytes(32).toString('hex'),
  digest: (token) => createHash('sha256').update(token).digest('hex'),
};

function createServerContainer() {
  const journeyService = createJourneys(journeyRepository, identity);
  const resolveSession = createSession(sessionRepository, identity);
  const auth = createAuth(
    createAuthRepository(transferOwnership),
    sessionRepository,
    identity,
    naverLogin,
  );
  const fetchWeather = createWeather({
    now: identity.now,
    demo: () => process.env.WEATHER_MODE === 'demo',
    current: liveWeather,
  });
  const fetchRestaurants = createRestaurants(naverSearch, naver);
  const fetchAlerts = createAlerts(kmaAlerts);
  const operations = createOperations(
    journeyService,
    naver,
    limits,
    createBriefing({
      ai: naver,
      now: identity.now,
      weather: fetchWeather,
      restaurants: fetchRestaurants,
      placeReviews: createPlaceReviews(naverSearch),
      alerts: fetchAlerts,
    }),
    identity.now,
  );
  const fetchCityWeather = createCityWeather({
    now: identity.now,
    demo: () => process.env.WEATHER_MODE === 'demo',
    current: liveCityWeather,
  });
  return {
    journeyService,
    resolveSession,
    auth,
    fetchWeather,
    fetchRestaurants,
    fetchAlerts,
    operations,
    fetchCityWeather,
  };
}

type ServerContainer = ReturnType<typeof createServerContainer>;

const globalServer = globalThis as unknown as {
  tourpassServer?: ServerContainer;
};
globalServer.tourpassServer ??= createServerContainer();
const server = globalServer.tourpassServer;

export const {
  resolveSession,
  auth,
  fetchWeather,
  fetchRestaurants,
  fetchAlerts,
  operations,
  fetchCityWeather,
} = server;
export const {
  journeys,
  saveJourney,
  saveRecord,
  getJourney,
  applyEdit,
  photoFor,
  hasPhoto,
  savePhoto,
} = server.journeyService;
export const capabilities = naver.capabilities;
export { naverMapClientId };
