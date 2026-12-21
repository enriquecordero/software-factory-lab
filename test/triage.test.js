import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSignal } from '../src/factory/signal.js';
import { buildTriageIssue, extractMarker, signalKey, runTriage } from '../src/factory/triage.js';

const signal = (over = {}) =>
  createSignal({
    source: 'linear',
    externalId: 'SOF-2',
    type: 'bug',
    title: 'Algo falla',
    detail: 'Detalle del fallo',
    url: 'https://linear.app/x/SOF-2',
    ...over,
  });

// Linear falso en memoria: responde segun la consulta y guarda los tickets creados.
function fakeLinear({ backlog = [], factoryIssues = [], triageEnabled = true } = {}) {
  const calls = { mutations: 0 };
  const created = [];
  const fetchImpl = async (_url, init) => {
    const { query, variables } = JSON.parse(init.body);
    let data;
    if (query.includes('query Backlog')) {
      data = { issues: { nodes: backlog } };
    } else if (query.includes('query Existing')) {
      data = { issues: { nodes: [...factoryIssues, ...created].map((i) => ({ description: i.description })) } };
    } else if (query.includes('query TeamContext')) {
      data = {
        teams: {
          nodes: [
            {
              id: 'team-1',
              states: { nodes: triageEnabled ? [{ id: 'st-triage', name: 'Triage', type: 'triage' }] : [] },
              labels: { nodes: [{ id: 'l-fab', name: 'fabrica' }, { id: 'l-bug', name: 'Bug' }] },
            },
          ],
        },
      };
    } else if (query.includes('mutation Create')) {
      calls.mutations += 1;
      const input = variables.input;
      created.push(input);
      data = {
        issueCreate: {
          success: true,
          issue: { identifier: `SOF-${100 + created.length}`, title: input.title, url: 'u', state: { name: 'Triage' } },
        },
      };
    } else {
      throw new Error(`consulta inesperada: ${query.slice(0, 40)}`);
    }
    return { ok: true, status: 200, json: async () => ({ data }) };
  };
  return { fetchImpl, calls, created };
}

const issue = (identifier, over = {}) => ({
  identifier,
  title: `Titulo ${identifier}`,
  description: null,
  url: `https://linear.app/x/${identifier}`,
  state: { name: 'Backlog' },
  labels: { nodes: [] },
  ...over,
});

test('buildTriageIssue incluye origen, instrucciones y marcador', () => {
  const d = buildTriageIssue(signal());
  assert.match(d.title, /^\[SOF-2\] Algo falla$/);
  assert.match(d.description, /Accepted/);
  assert.match(d.description, /Canceled/);
  assert.equal(extractMarker(d.description), 'linear:SOF-2');
  assert.deepEqual(d.labelNames, ['fabrica', 'bug']);
});

test('buildTriageIssue tolera senales sin detalle ni enlace', () => {
  const d = buildTriageIssue(signal({ detail: '', url: null, type: 'feedback' }));
  assert.match(d.description, /Sin descripcion/);
  assert.deepEqual(d.labelNames, ['fabrica']);
});

test('extractMarker devuelve null si no hay marcador', () => {
  assert.equal(extractMarker(null), null);
  assert.equal(extractMarker('texto normal'), null);
  assert.equal(signalKey(signal()), 'linear:SOF-2');
});

test('simulacion (sin apply) no crea nada', async () => {
  const fake = fakeLinear({ backlog: [issue('SOF-2'), issue('SOF-3')] });
  const r = await runTriage({ apiKey: 'k', teamKey: 'SOF', fetchImpl: fake.fetchImpl });
  assert.equal(r.drafts.length, 2);
  assert.equal(r.created.length, 0);
  assert.equal(fake.calls.mutations, 0);
});

test('apply crea un ticket por senal nueva', async () => {
  const fake = fakeLinear({ backlog: [issue('SOF-2', { labels: { nodes: [{ name: 'Bug' }] } }), issue('SOF-3')] });
  const r = await runTriage({ apiKey: 'k', teamKey: 'SOF', apply: true, fetchImpl: fake.fetchImpl });
  assert.equal(r.created.length, 2);
  assert.equal(fake.created[0].stateId, 'st-triage');
  assert.deepEqual(fake.created[0].labelIds, ['l-fab', 'l-bug']);
  assert.deepEqual(fake.created[1].labelIds, ['l-fab']);
});

test('segunda ejecucion no crea duplicados (idempotente)', async () => {
  const fake = fakeLinear({ backlog: [issue('SOF-2'), issue('SOF-3')] });
  const run = () => runTriage({ apiKey: 'k', teamKey: 'SOF', apply: true, fetchImpl: fake.fetchImpl });
  await run();
  const second = await run();
  assert.equal(second.created.length, 0);
  assert.equal(second.skipped, 2);
  assert.equal(fake.calls.mutations, 2);
});

test('una senal ya cancelada en Linear tampoco se vuelve a crear', async () => {
  const cancelled = { description: 'x\n`factory-signal: linear:SOF-2`' };
  const fake = fakeLinear({ backlog: [issue('SOF-2')], factoryIssues: [cancelled] });
  const r = await runTriage({ apiKey: 'k', teamKey: 'SOF', apply: true, fetchImpl: fake.fetchImpl });
  assert.equal(r.drafts.length, 0);
  assert.equal(fake.calls.mutations, 0);
});

test('falla con claridad si Triage no esta activado', async () => {
  const fake = fakeLinear({ backlog: [issue('SOF-2')], triageEnabled: false });
  await assert.rejects(
    runTriage({ apiKey: 'k', teamKey: 'SOF', apply: true, fetchImpl: fake.fetchImpl }),
    /Triage/,
  );
});
