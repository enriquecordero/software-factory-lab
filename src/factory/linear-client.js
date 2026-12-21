// Cliente minimo de la API GraphQL de Linear. La clave solo viaja en la cabecera.

export const LINEAR_URL = 'https://api.linear.app/graphql';

export async function linearRequest({ apiKey, query, variables = {}, fetchImpl = fetch }) {
  if (!apiKey) throw new Error('Falta LINEAR_API_KEY');

  const response = await fetchImpl(LINEAR_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: apiKey },
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) {
    throw new Error(`Linear respondio ${response.status}`);
  }
  const body = await response.json();
  if (body.errors) {
    throw new Error(`Linear devolvio errores: ${body.errors.map((e) => e.message).join('; ')}`);
  }
  return body.data;
}

export const normalize = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
