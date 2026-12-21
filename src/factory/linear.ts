import { createSignal, type Signal } from './signal.ts';
import { linearRequest, normalize, type FetchLike } from './linear-client.ts';

// Los tickets creados por la fabrica llevan esta etiqueta; no deben volver a
// entrar como senal o se formaria un bucle.
export const FACTORY_LABEL = 'fabrica';

// Estados de Linear desde los que un ticket cuenta como senal.
export const INTAKE_STATES: readonly string[] = ['Backlog', 'Todo'];

export interface BacklogIssue {
  identifier: string;
  title: string;
  description: string | null;
  url: string;
  state: { name: string };
  labels: { nodes: { name: string }[] };
}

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

export function issueToSignal(issue: BacklogIssue): Signal {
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

export function isFactoryIssue(issue: Pick<BacklogIssue, 'labels'>): boolean {
  return issue.labels.nodes.some((l) => normalize(l.name) === FACTORY_LABEL);
}

export interface FetchBacklogOptions {
  apiKey: string | undefined;
  teamKey: string | undefined;
  states?: readonly string[];
  fetchImpl?: FetchLike;
}

export async function fetchBacklogSignals({
  apiKey,
  teamKey,
  states = INTAKE_STATES,
  fetchImpl = fetch,
}: FetchBacklogOptions): Promise<Signal[]> {
  if (!teamKey) throw new Error('Falta la clave del equipo (teamKey)');

  const data = await linearRequest<{ issues: { nodes: BacklogIssue[] } }>({
    apiKey,
    query: QUERY,
    variables: { teamKey, states },
    fetchImpl,
  });

  return data.issues.nodes.filter((i) => !isFactoryIssue(i)).map(issueToSignal);
}
