import type { PoolClient } from 'pg';
import { query, transaction } from '../../../adapters/postgres';
import { ApplicationError } from '../../../kernel/errors';
import type { AuthRepository } from '../application/auth';
import type { SessionRepository } from '../application/session';

async function deleteSession(client: PoolClient, token: string) {
  await client.query(
    `WITH
       d1 AS (DELETE FROM sessions WHERE token = $1),
       d2 AS (DELETE FROM account_sessions WHERE token = $1)
     DELETE FROM oauth_states WHERE session = $1`,
    [token],
  );
}

export const sessionRepository: SessionRepository = {
  async owner(hash, now) {
    const { rows } = await query<{ owner: string }>(
      `SELECT COALESCE(a.owner, s.token) AS owner
       FROM sessions s
       LEFT JOIN account_sessions a ON a.token = s.token
       WHERE s.token = $1 AND s.expires > $2`,
      [hash, now],
    );
    return rows[0]?.owner;
  },
  async insert(owner, expires) {
    await query('INSERT INTO sessions (token, expires) VALUES ($1, $2)', [
      owner,
      expires,
    ]);
  },
};

export function createAuthRepository(
  transferOwnership: (previous: string, owner: string) => Promise<void>,
): AuthRepository {
  return {
    async attempt(state, session, expires) {
      await transaction(async (client) => {
        await client.query(
          'DELETE FROM oauth_states WHERE expires <= $1 OR session = $2',
          [Date.now(), session],
        );
        await client.query(
          'INSERT INTO oauth_states (state, session, expires) VALUES ($1, $2, $3)',
          [state, session, expires],
        );
      });
    },
    async consume(state, session, now) {
      const { rowCount } = await query(
        'DELETE FROM oauth_states WHERE state = $1 AND session = $2 AND expires > $3 RETURNING state',
        [state, session, now],
      );
      return (rowCount ?? 0) > 0;
    },
    async login(previous, next, owner, now) {
      await transaction(async (client) => {
        const { rows } = await client.query<{ owner: string }>(
          `SELECT COALESCE(a.owner, s.token) AS owner
         FROM sessions s
         LEFT JOIN account_sessions a ON a.token = s.token
         WHERE s.token = $1 AND s.expires > $2
         FOR UPDATE OF s`,
          [previous, now],
        );
        const current = rows[0]?.owner;
        if (!current)
          throw new ApplicationError(
            'SESSION_REQUIRED',
            '로그인 세션이 만료되었습니다. 다시 시도해 주세요.',
          );
        if (current === previous) await transferOwnership(previous, owner);
        await deleteSession(client, previous);
        await client.query(
          'INSERT INTO sessions (token, expires) VALUES ($1, $2)',
          [next, now + 30 * 86400000],
        );
        await client.query(
          'INSERT INTO account_sessions (token, owner) VALUES ($1, $2)',
          [next, owner],
        );
      });
    },
    revoke: (hash) => transaction((client) => deleteSession(client, hash)),
  };
}
