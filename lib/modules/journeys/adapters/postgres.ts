import { inTransaction, query, transaction } from '../../../adapters/postgres';
import type { JourneyRepository } from '../application/journeys';
import type { Journey } from '../domain/contracts';

export async function transferOwnership(previous: string, owner: string) {
  await transaction(async () => {
    await query('UPDATE journeys SET owner = $1 WHERE owner = $2', [
      owner,
      previous,
    ]);
    await query('UPDATE photos SET owner = $1 WHERE owner = $2', [
      owner,
      previous,
    ]);
  });
}

export const journeyRepository: JourneyRepository = {
  async list(owner) {
    const { rows } = await query<{ data: Journey }>(
      'SELECT data FROM journeys WHERE owner = $1 ORDER BY seq DESC',
      [owner],
    );
    return rows.map((row) => row.data);
  },
  async find(owner, id) {
    const lock = inTransaction() ? ' FOR UPDATE' : '';
    const { rows } = await query<{ data: Journey }>(
      `SELECT data FROM journeys WHERE id = $1 AND owner = $2${lock}`,
      [id, owner],
    );
    return rows[0]?.data;
  },
  async insert(owner, journey) {
    await query(
      'INSERT INTO journeys (id, owner, data) VALUES ($1, $2, $3::jsonb)',
      [journey.id, owner, JSON.stringify(journey)],
    );
  },
  async update(owner, journey) {
    await query(
      'UPDATE journeys SET data = $1::jsonb WHERE id = $2 AND owner = $3',
      [JSON.stringify(journey), journey.id, owner],
    );
  },
  async photo(owner, journey, place) {
    const { rows } = await query<{ id: string; image: Buffer }>(
      'SELECT id, image FROM photos WHERE owner = $1 AND journey = $2 AND place = $3',
      [owner, journey, place],
    );
    const row = rows[0];
    return row
      ? {
          id: row.id,
          image: new Uint8Array(
            row.image.buffer,
            row.image.byteOffset,
            row.image.byteLength,
          ),
        }
      : undefined;
  },
  async hasPhoto(owner, journey, place) {
    const { rowCount } = await query(
      'SELECT 1 FROM photos WHERE owner = $1 AND journey = $2 AND place = $3',
      [owner, journey, place],
    );
    return (rowCount ?? 0) > 0;
  },
  async photoPlaces(owner, journey) {
    const { rows } = await query<{ place: string }>(
      'SELECT place FROM photos WHERE journey = $1 AND owner = $2',
      [journey, owner],
    );
    return rows.map((row) => row.place);
  },
  async putPhoto(owner, journey, place, photo) {
    await query(
      `INSERT INTO photos (id, owner, journey, place, image)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (journey, place)
       DO UPDATE SET image = EXCLUDED.image, id = EXCLUDED.id`,
      [
        photo.id,
        owner,
        journey,
        place,
        Buffer.from(
          photo.image.buffer,
          photo.image.byteOffset,
          photo.image.byteLength,
        ),
      ],
    );
  },
  transaction: (operation) => transaction(() => operation()),
};
