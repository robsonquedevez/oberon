import type {
  ExecutionDto,
  ExecutionPageDto,
  ListExecutionsQuery,
  ListRoundsQuery,
  RoundDto,
  RoundPageDto,
  UserDto,
  UserPageDto,
} from '@oberon/contracts';
import type { ApiClient } from './api-client.js';

export function withQuery(path: string, query: object): string {
  const entries = Object.entries(query)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => [key, String(value)]);
  return `${path}?${new URLSearchParams(entries)}`;
}

/** Segue as páginas até o fim. As listas do app são de uma empresa só, então são curtas. */
async function allPages<P extends { nextCursor: string | null }>(
  api: ApiClient,
  path: string,
  query: object,
): Promise<P[]> {
  const pages: P[] = [];
  let cursor: string | undefined;
  do {
    const page = await api.get<P>(withQuery(path, { ...query, limit: 100, cursor }));
    pages.push(page);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return pages;
}

export const allUsers = async (api: ApiClient): Promise<UserDto[]> =>
  (await allPages<UserPageDto>(api, '/v1/users', {})).flatMap((p) => p.users);

export const allRounds = async (api: ApiClient, query: ListRoundsQuery): Promise<RoundDto[]> =>
  (await allPages<RoundPageDto>(api, '/v1/rounds', query)).flatMap((p) => p.rounds);

export const allExecutions = async (
  api: ApiClient,
  query: ListExecutionsQuery,
): Promise<ExecutionDto[]> =>
  (await allPages<ExecutionPageDto>(api, '/v1/executions', query)).flatMap((p) => p.executions);
