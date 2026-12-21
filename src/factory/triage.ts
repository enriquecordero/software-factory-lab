import { linearRequest, normalize, type FetchLike } from './linear-client.ts';
import { fetchBacklogSignals, FACTORY_LABEL } from './linear.ts';
import type { Signal } from './signal.ts';

// Etapa 2: cada senal nueva se convierte en un ticket en "Triage" con la
// etiqueta "fabrica". La decision (Accepted o Canceled) la toma una persona.

const MARKER_PREFIX = 'factory-signal:';
const MARKER_REGEX = /factory-signal:\s*([^\s`]+)/;

export interface TriageDraft {
  key: string;
  title: string;
  description: string;
  labelNames: string[];
}

export interface CreatedIssue {
  identifier: string;
  title: string;
  url: string;
  state: { name: string };
}

export interface TriageResult {
  signals: number;
  skipped: number;
  drafts: TriageDraft[];
  created: CreatedIssue[];
}

export interface TeamContext {
  teamId: string;
  triageStateId: string;
  labelIds: Map<string, string>;
}

interface Credentials {
  apiKey: string | undefined;
  teamKey: string | undefined;
  fetchImpl?: FetchLike;
}

export const signalKey = (signal: Pick<Signal, 'source' | 'externalId'>): string =>
  `${signal.source}:${signal.externalId}`;

export function buildTriageIssue(signal: Signal): TriageDraft {
  const lines = [
    `**Tipo de senal:** ${signal.type}`,
    `**Origen:** ${signal.source} ${signal.externalId}${signal.url ? ` (${signal.url})` : ''}`,
    '',
    signal.detail.trim() === '' ? '_Sin descripcion en el origen._' : signal.detail.trim(),
    '',
    '---',
    'Para que la fabrica escriba la spec, pasa este ticket a **Accepted**. ' +
      'Si no hace falta, pasalo a **Canceled**.',
    '',
    `Origen (no editar): \`${MARKER_PREFIX} ${signalKey(signal)}\``,
  ];
  return {
    key: signalKey(signal),
    title: `[${signal.externalId}] ${signal.title}`,
    description: lines.join('\n'),
    labelNames: signal.type === 'bug' ? [FACTORY_LABEL, 'bug'] : [FACTORY_LABEL],
  };
}

export function extractMarker(description: string | null | undefined): string | null {
  const match = MARKER_REGEX.exec(description ?? '');
  return match?.[1] ?? null;
}

const EXISTING_QUERY = `
  query Existing($teamKey: String!, $label: String!) {
    issues(
      first: 250
      includeArchived: true
      filter: {
        team: { key: { eq: $teamKey } }
        labels: { some: { name: { eq: $label } } }
      }
    ) {
      nodes { description }
    }
  }
`;

// Incluye tickets cancelados y archivados: una senal ya descartada no debe
// volver a crearse. Limite del laboratorio: 250 tickets de fabrica.
export async function fetchExistingKeys({
  apiKey,
  teamKey,
  fetchImpl = fetch,
}: Credentials): Promise<Set<string>> {
  const data = await linearRequest<{ issues: { nodes: { description: string | null }[] } }>({
    apiKey,
    query: EXISTING_QUERY,
    variables: { teamKey, label: FACTORY_LABEL },
    fetchImpl,
  });
  const keys = data.issues.nodes.map((i) => extractMarker(i.description));
  return new Set(keys.filter((k): k is string => k !== null));
}

const CONTEXT_QUERY = `
  query TeamContext($teamKey: String!) {
    teams(filter: { key: { eq: $teamKey } }) {
      nodes {
        id
        states { nodes { id name type } }
        labels { nodes { id name } }
      }
    }
  }
`;

interface TeamContextData {
  teams: {
    nodes: {
      id: string;
      states: { nodes: { id: string; name: string; type: string }[] };
      labels: { nodes: { id: string; name: string }[] };
    }[];
  };
}

export async function fetchTeamContext({
  apiKey,
  teamKey,
  fetchImpl = fetch,
}: Credentials): Promise<TeamContext> {
  const data = await linearRequest<TeamContextData>({
    apiKey,
    query: CONTEXT_QUERY,
    variables: { teamKey },
    fetchImpl,
  });
  const team = data.teams.nodes[0];
  if (!team) throw new Error(`No existe el equipo ${teamKey}`);

  const triage = team.states.nodes.find((s) => s.type === 'triage');
  if (!triage) throw new Error('El equipo no tiene el estado Triage activado');

  const labelIds = new Map(team.labels.nodes.map((l) => [normalize(l.name), l.id] as const));
  if (!labelIds.has(FACTORY_LABEL)) {
    throw new Error(`Falta la etiqueta "${FACTORY_LABEL}" en el equipo`);
  }
  return { teamId: team.id, triageStateId: triage.id, labelIds };
}

const CREATE_MUTATION = `
  mutation Create($input: IssueCreateInput!) {
    issueCreate(input: $input) {
      success
      issue { identifier title url state { name } }
    }
  }
`;

export interface RunTriageOptions extends Credentials {
  apply?: boolean;
}

export async function runTriage({
  apiKey,
  teamKey,
  apply = false,
  fetchImpl = fetch,
}: RunTriageOptions): Promise<TriageResult> {
  const signals = await fetchBacklogSignals({ apiKey, teamKey, fetchImpl });
  const existing = await fetchExistingKeys({ apiKey, teamKey, fetchImpl });

  const fresh = signals.filter((s) => !existing.has(signalKey(s)));
  const drafts = fresh.map(buildTriageIssue);
  const result: TriageResult = {
    signals: signals.length,
    skipped: signals.length - fresh.length,
    drafts,
    created: [],
  };
  if (!apply || drafts.length === 0) return result;

  const ctx = await fetchTeamContext({ apiKey, teamKey, fetchImpl });
  // Uno a uno: si algo falla a mitad, lo ya creado queda marcado y no se repite.
  for (const draft of drafts) {
    const labelIds = draft.labelNames
      .map((n) => ctx.labelIds.get(normalize(n)))
      .filter((id): id is string => id !== undefined);
    const data = await linearRequest<{
      issueCreate: { success: boolean; issue: CreatedIssue };
    }>({
      apiKey,
      query: CREATE_MUTATION,
      variables: {
        input: {
          teamId: ctx.teamId,
          stateId: ctx.triageStateId,
          title: draft.title,
          description: draft.description,
          labelIds,
        },
      },
      fetchImpl,
    });
    if (!data.issueCreate.success) throw new Error(`No se pudo crear: ${draft.title}`);
    result.created.push(data.issueCreate.issue);
  }
  return result;
}
