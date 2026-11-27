import type { z } from 'zod';
import { ApplicationError } from '@/lib/kernel/errors';
import type {
  Journey,
  recordInput,
} from '@/lib/modules/journeys/domain/contracts';
import { assertEditable } from '@/lib/modules/journeys/domain/journey';
import type { IdentityPort } from '../../../kernel/ports';

export type JourneyDraft = Pick<
  Journey,
  'name' | 'date' | 'placeIds' | 'event'
>;
export type RecordInput = z.infer<typeof recordInput>;
export type Photo = { id: string; image: Uint8Array };

export interface JourneyRepository {
  list(owner: string): Promise<Journey[]>;
  find(owner: string, id: string): Promise<Journey | undefined>;
  insert(owner: string, journey: Journey): Promise<void>;
  update(owner: string, journey: Journey): Promise<void>;
  photo(
    owner: string,
    journey: string,
    place: string,
  ): Promise<Photo | undefined>;
  hasPhoto?(owner: string, journey: string, place: string): Promise<boolean>;
  photoPlaces(owner: string, journey: string): Promise<string[]>;
  putPhoto(
    owner: string,
    journey: string,
    place: string,
    photo: Photo,
  ): Promise<void>;
  transaction<T>(operation: () => Promise<T>): Promise<T>;
}

export function createJourneys(
  repository: JourneyRepository,
  identity: IdentityPort,
) {
  async function getJourney(owner: string, id: string) {
    const journey = await repository.find(owner, id);
    if (!journey)
      throw new ApplicationError('NOT_FOUND', '여행을 찾을 수 없습니다.');
    return journey;
  }
  async function saveJourney(owner: string, input: JourneyDraft) {
    const journey: Journey = {
      ...input,
      id: identity.id(),
      createdAt: new Date(identity.now()).toISOString(),
      revision: identity.id(),
      records: {},
    };
    await repository.insert(owner, journey);
    return journey;
  }
  async function saveRecord(owner: string, input: RecordInput) {
    return repository.transaction(async () => {
      const journey = await getJourney(owner, input.journeyId);
      if (!journey.placeIds.includes(input.placeId))
        throw new ApplicationError(
          'NOT_FOUND',
          '여행 또는 장소를 찾을 수 없습니다.',
        );
      journey.revision = identity.id();
      journey.records[input.placeId] = {
        rating: input.rating,
        note: input.note,
      };
      await repository.update(owner, journey);
      return journey;
    });
  }
  async function applyEdit(
    owner: string,
    id: string,
    expected: string,
    proposal: Pick<Journey, 'name' | 'date' | 'placeIds'>,
  ) {
    return repository.transaction(async () => {
      const current = await getJourney(owner, id);
      assertEditable(
        current,
        expected,
        proposal,
        await repository.photoPlaces(owner, id),
      );
      const next = { ...current, ...proposal, revision: identity.id() };
      await repository.update(owner, next);
      return next;
    });
  }
  async function photoFor(owner: string, journey: string, place: string) {
    await getJourney(owner, journey);
    return repository.photo(owner, journey, place);
  }
  async function hasPhoto(owner: string, journey: string, place: string) {
    await getJourney(owner, journey);
    return repository.hasPhoto
      ? repository.hasPhoto(owner, journey, place)
      : Boolean(await repository.photo(owner, journey, place));
  }
  async function savePhoto(
    owner: string,
    journey: string,
    place: string,
    image: Uint8Array,
  ) {
    return repository.transaction(async () => {
      const current = await getJourney(owner, journey);
      if (!current.placeIds.includes(place))
        throw new ApplicationError(
          'INVALID_INPUT',
          '여행에 담은 장소의 사진만 저장할 수 있습니다.',
        );
      await repository.putPhoto(owner, journey, place, {
        id: identity.id(),
        image,
      });
      current.revision = identity.id();
      await repository.update(owner, current);
      return current;
    });
  }
  return {
    journeys: (owner: string) => repository.list(owner),
    getJourney,
    saveJourney,
    saveRecord,
    applyEdit,
    photoFor,
    hasPhoto,
    savePhoto,
  };
}
export type JourneyService = ReturnType<typeof createJourneys>;
