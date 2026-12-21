import { createSignal } from './signal.js';
import { linearRequest, normalize } from './linear-client.js';

// Los tickets creados por la fabrica llevan esta etiqueta; no deben volver a
// entrar como senal o se formaria un bucle.
export const FACTORY_LABEL = 'fabrica';

// Estados de Linear desde los que un ticket cuenta como senal.
export const INTAKE_STATES = ['Backlog', 'Todo'];

const QUERY = `
  query Backlog($teamKey: String!, $states: [String!]) {
    issues(
      first: 100
      filter: {
        team: { key: { eq: $teamKey } }
        state: { name: { in: $states } }
      }
    ) {
      nodes {
        identifier
        title
        description
        url
        state { name }
        labels { nodes { name } }
      }
    }
  }
`;

export function issueToSignal(issue) {
  const labels = issue.labels.nodes.map((l) => normalize(l.name));
  const type = labels.includes('bug') ? 'bug' : 'feedback';
  return createSignal({
    source: 'linear',
    externalId: issue.identifier,
    type,
    title: issue.title,
    detail: issue.description ?? '',
    url: issue.url,
  });
}

export function isFactoryIssue(issue) {
  return issue.labels.nodes.some((l) => normalize(l.name) === FACTORY_LABEL);
}

export async function fetchBacklogSignals({
  apiKey,
  teamKey,
  states = INTAKE_STATES,
  fetchImpl = fetch,
}) {
  if (!teamKey) throw new Error('Falta la clave del equipo (teamKey)');

  const data = await linearRequest({
    apiKey,
    query: QUERY,
    variables: { teamKey, states },
    fetchImpl,
  });

  return data.issues.nodes.filter((i) => !isFactoryIssue(i)).map(issueToSignal);
}
