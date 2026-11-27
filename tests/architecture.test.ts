import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import test from 'node:test';
import type { AIPort } from '../lib/adapters/naver';
import type { IdentityPort } from '../lib/kernel/ports';
import { createOperations } from '../lib/modules/assistant/application/operations';
import {
  createSession,
  type SessionRepository,
} from '../lib/modules/identity/application/session';
import {
  createJourneys,
  type JourneyRepository,
} from '../lib/modules/journeys/application/journeys';
import type { Journey } from '../lib/modules/journeys/domain/contracts';
import { revisionOf } from '../lib/modules/journeys/domain/journey';
import { createWeather } from '../lib/modules/weather/application/weather';
import { buildDemoWeather } from '../lib/modules/weather/domain/weather';

const root = resolve(import.meta.dirname, '..');
function files(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory()
      ? files(path)
      : path.endsWith('.ts') || path.endsWith('.tsx')
        ? [path]
        : [];
  });
}
// 목록의 앞에 있는 모듈만 참조하므로 허용 목록 자체도 순환할 수 없다.
const dependencies: Record<string, string[]> = {
  catalog: [],
  identity: [],
  journeys: ['catalog'],
  weather: ['catalog'],
  restaurants: ['weather'],
  briefing: ['catalog', 'weather', 'restaurants'],
  recommendation: ['catalog'],
  assistant: ['catalog', 'journeys', 'weather', 'briefing', 'recommendation'],
};
const dataFiles = new Set(
  ['places', 'place-labels', 'place-label-overrides', 'gyeonggi-map'].map(
    (name) => `data/${name}.json`,
  ),
);

function allowed(path: string, target: string) {
  const [area, group, owner, layer] = path.split('/');
  const feature = area === 'lib' && group === 'modules';
  const [, , other, ...parts] = target.split('/');
  const adapter = layer === 'adapters';
  if (area === 'lib' && group === 'kernel')
    return target.startsWith('lib/kernel/');
  if (!target.startsWith('lib/modules/')) {
    if (!feature) return true;
    return (
      target.startsWith('lib/kernel/') ||
      (owner === 'catalog' && dataFiles.has(target)) ||
      (adapter &&
        ['lib/adapters/postgres', 'lib/adapters/upstream'].includes(target))
    );
  }
  const entry = parts.join('/');
  if (!feature) {
    if (
      path === 'scripts/label-places.ts' &&
      target === 'lib/modules/catalog/labels'
    )
      return true;
    if (path === 'lib/server.ts' && parts[0] === 'adapters') return true;
    return entry === 'public' || (area === 'lib' && entry === 'api');
  }
  const domain =
    layer === 'domain' || layer === 'public.ts' || layer === 'labels.ts';
  if (other !== owner)
    return (
      dependencies[owner].includes(other) &&
      (entry === 'public' || (!domain && entry === 'api'))
    );
  if (domain) return parts[0] === 'domain';
  return adapter || parts[0] === 'domain' || parts[0] === 'application';
}

test('모듈은 허용 방향으로 공개 진입점만 참조하며 내부 계층은 I/O를 사용하지 않는다', () => {
  const order = Object.keys(dependencies);
  for (const [i, name] of order.entries()) {
    for (const dep of dependencies[name])
      assert.ok(order.slice(0, i).includes(dep), `${name} -> ${dep}`);
  }
  for (const dir of ['lib', 'components', 'app', 'scripts']) {
    for (const file of files(resolve(root, dir))) {
      const path = relative(root, file).split(sep).join('/');
      const [, group, owner, layer] = path.split('/');
      const feature = path.startsWith('lib/modules/');
      if (feature) assert.ok(Object.hasOwn(dependencies, owner), path);
      const inner =
        (feature && layer !== 'adapters') ||
        (dir === 'lib' && group === 'kernel');
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(
        /\b(?:from\s*|import\s*(?:\(\s*)?|require\s*\(\s*)(['"])([^'"]+)\1/g,
      )) {
        const name = match[2];
        if (!name.startsWith('@/') && !name.startsWith('.')) {
          assert.ok(!inner || name === 'zod', `${path} -> ${name}`);
          continue;
        }
        const target = relative(
          root,
          name.startsWith('@/')
            ? resolve(root, name.slice(2))
            : resolve(dirname(file), name),
        )
          .split(sep)
          .join('/');
        assert.ok(allowed(path, target), `${path} -> ${target}`);
      }
      if (inner)
        assert.doesNotMatch(
          source,
          /\b(?:process\.env|Date\.now\s*\(|fetch\s*\(|new Request\b|Response\.|Buffer\.|toolCalls|toolChoice|dataUri|imageData|require\s*\(|import\s*\()/,
          path,
        );
    }
  }
});

test('라우트는 조립 지점을 사용한다', () => {
  for (const file of files(resolve(root, 'app'))) {
    const source = readFileSync(file, 'utf8');
    assert.doesNotMatch(
      source,
      /(?:node:sqlite|\bpg\b|adapters\/(?:sqlite|postgres|naver|open-meteo))/,
    );
  }
});

function memory() {
  const rows = new Map<string, Journey>();
  let inTransaction = false;
  const repository: JourneyRepository = {
    list: async (owner) =>
      [...rows]
        .filter(([key]) => key.startsWith(`${owner}:`))
        .map(([, value]) => structuredClone(value)),
    find: async (owner, id) => structuredClone(rows.get(`${owner}:${id}`)),
    async insert(owner, journey) {
      rows.set(`${owner}:${journey.id}`, structuredClone(journey));
    },
    async update(owner, journey) {
      assert.ok(inTransaction);
      rows.set(`${owner}:${journey.id}`, structuredClone(journey));
    },
    photo: async () => undefined,
    photoPlaces: async () => [],
    async putPhoto() {
      assert.ok(inTransaction);
    },
    async transaction(operation) {
      assert.equal(inTransaction, false);
      inTransaction = true;
      try {
        return await operation();
      } finally {
        inTransaction = false;
      }
    },
  };
  let next = 0;
  const identity: IdentityPort = {
    id: () => `id-${++next}`,
    now: () => 1000,
    token: () => 'a'.repeat(64),
    digest: (token) => `hash:${token}`,
  };
  return { service: createJourneys(repository, identity), identity };
}
const draft = {
  name: '바다 여행',
  date: '2026-11-15',
  placeIds: ['PLACE_REAL_001', 'PLACE_REAL_003'],
};
function ai(overrides: Partial<AIPort> = {}): AIPort {
  const unexpected = async (): Promise<never> => {
    throw Error('unexpected external call');
  };
  return {
    capabilities: () => ({
      clova: false,
      voice: false,
      translate: false,
      ocr: false,
    }),
    recommend: unexpected,
    guide: unexpected,
    proposeEdit: unexpected,
    diary: unexpected,
    poster: unexpected,
    translate: unexpected,
    voice: unexpected,
    briefing: unexpected,
    placeReasons: unexpected,
    restaurantMenus: unexpected,
    ocr: unexpected,
    ...overrides,
  };
}

test('여행 유스케이스는 저장소 대역으로 소유권·충돌·기록 보호를 트랜잭션 안에서 검사한다', async () => {
  const { service } = memory();
  const saved = await service.saveJourney('owner', draft);
  await assert.rejects(
    service.getJourney('other', saved.id),
    /찾을 수 없습니다/,
  );
  await service.saveRecord('owner', {
    journeyId: saved.id,
    placeId: draft.placeIds[0],
    rating: 5,
    note: '비공개 메모',
  });
  const current = await service.getJourney('owner', saved.id);
  await assert.rejects(
    service.applyEdit('owner', saved.id, revisionOf(saved), draft),
    /변경되었습니다/,
  );
  await assert.rejects(
    service.applyEdit('owner', saved.id, revisionOf(current), {
      ...draft,
      placeIds: [draft.placeIds[1]],
    }),
    /방문 기록/,
  );
  const edited = await service.applyEdit(
    'owner',
    saved.id,
    revisionOf(current),
    {
      ...draft,
      placeIds: [...draft.placeIds].reverse(),
    },
  );
  assert.equal(edited.records[draft.placeIds[0]].note, '비공개 메모');
});

test('추천 유스케이스는 만족도만 외부에 전달하고 한도 초과 시 이미지 처리를 시작하지 않는다', async () => {
  const { service } = memory();
  const saved = await service.saveJourney('owner', draft);
  await service.saveRecord('owner', {
    journeyId: saved.id,
    placeId: draft.placeIds[0],
    rating: 5,
    note: 'SECRET_NOTE',
  });
  let calls = 0;
  const provider = ai({
    capabilities: () => ({
      clova: true,
      voice: false,
      translate: false,
      ocr: false,
    }),
    recommend: async (_prompt, candidates, feedback) => {
      calls++;
      assert.deepEqual(feedback, [{ placeId: draft.placeIds[0], rating: 5 }]);
      return {
        title: '여행',
        summary: '추천',
        stops: [{ placeId: candidates[0].id, reason: '바다' }],
      };
    },
  });
  const operations = createOperations(service, provider, {
    consume: async () => true,
  });
  await operations.recommendation('owner', {
    prompt: '바다 여행',
    region: '전체',
  });
  assert.equal(calls, 1);
  const blocked = createOperations(service, provider, {
    consume: async () => false,
  });
  const load = async () => {
    assert.fail('한도 초과 요청의 이미지를 읽으면 안 된다');
  };
  await assert.rejects(
    blocked.uploadPhoto('owner', saved.id, draft.placeIds[0], load),
    /한도/,
  );
  await assert.rejects(blocked.poster('owner', load), /한도/);
});

test('세션과 날씨 유스케이스는 쿠키·환경 변수·네트워크 없이 포트로 실행한다', async () => {
  const { identity } = memory();
  const sessions = new Map<string, number>();
  const repository: SessionRepository = {
    owner: async (hash, now) =>
      (sessions.get(hash) ?? 0) > now ? hash : undefined,
    insert: async (owner, expires) => {
      sessions.set(owner, expires);
    },
  };
  const session = createSession(repository, identity);
  await assert.rejects(session(undefined), /세션/);
  const created = await session(undefined, true);
  assert.equal(created.token?.length, 64);
  assert.deepEqual(await session(created.token), { owner: created.owner });
  assert.equal(sessions.get(created.owner), 1000 + 30 * 86400000);
  const weather = createWeather({
    now: () => Date.parse('2026-11-17T15:00:00Z'),
    demo: () => false,
    current: async () => {
      throw Error('offline');
    },
  });
  const fallback = await weather('수원시');
  assert.equal(fallback.mode, 'demo');
  assert.equal(fallback.daily[0].date, '2026-11-18');
  assert.equal(fallback.observedAt, '2026-11-18 시연 기준');
  await assert.rejects(weather('없는 지역'));
});

test('날씨 도메인은 같은 기준 시간에 같은 결과를 내고 한국 자정·연도 경계를 반영한다', () => {
  const before = Date.parse('2026-12-31T14:59:59Z');
  const after = before + 1000;
  const first = buildDemoWeather('전체', before);
  assert.deepEqual(first, buildDemoWeather('전체', before));
  assert.deepEqual(
    first.daily.map((day) => day.date),
    ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'],
  );
  assert.equal(buildDemoWeather('전체', after).daily[0].date, '2027-01-01');
});
