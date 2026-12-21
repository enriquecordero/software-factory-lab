// Cliente minimo de la API GraphQL de Linear. La clave solo viaja en la cabecera.

export const LINEAR_URL = 'https://api.linear.app/graphql';

// Forma minima de `fetch` que necesitamos; permite inyectar un falso en los tests.
export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface LinearRequest {
  apiKey: string | undefined;
  query: string;
  variables?: Record<string, unknown>;
  fetchImpl?: FetchLike;
}

interface GraphQLBody<T> {
  data?: T;
  errors?: { message: string }[];
}

export async function linearRequest<T>({
  apiKey,
  query,
  variables = {},
  fetchImpl = fetch,
}: LinearRequest): Promise<T> {
  if (!apiKey) throw new Error('Falta LINEAR_API_KEY');

  const response = await fetchImpl(LINEAR_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: apiKey },
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) {
    throw new Error(`Linear respondio ${response.status}`);
  }
  const body = (await response.json()) as GraphQLBody<T>;
  if (body.errors) {
    throw new Error(`Linear devolvio errores: ${body.errors.map((e) => e.message).join('; ')}`);
  }
  if (body.data === undefined) {
    throw new Error('Linear respondio sin datos');
  }
  return body.data;
}

export const normalize = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
