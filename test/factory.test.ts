import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSignal } from '../src/factory/signal.ts';
import { parseEnv } from '../src/factory/env.ts';
import { fetchBacklogSignals, issueToSignal, type BacklogIssue } from '../src/factory/linear.ts';
import type { FetchLike } from '../src/factory/linear-client.ts';

const issue = (over: Partial<BacklogIssue> = {}): BacklogIssue => ({
  identifier: 'SOF-7',
  title: 'Falla al completar',
  description: 'Detalle',
  url: 'https://linear.app/x/issue/SOF-7',
  state: { name: 'Backlog' },
  labels: { nodes: [] },
  ...over,
});

interface FakeOptions {
  ok?: boolean;
  status?: number;
  errors?: { message: string }[];
}

const fakeFetch =
  (nodes: BacklogIssue[], { ok = true, status = 200, errors }: FakeOptions = {}): FetchLike =>
  async () => ({
    ok,
    status,
    json: async () => (errors ? { errors } : { data: { issues: { nodes } } }),
  });

test('createSignal valida tipo y titulo', () => {
  assert.throws(() => createSignal({ source: 'x', externalId: '1', type: 'nope', title: 'a' }), /no valido/);
  assert.throws(() => createSignal({ source: 'x', externalId: '1', type: 'bug', title: ' ' }), /titulo/);
});

test('createSignal devuelve un objeto inmutable', () => {
  const s = createSignal({ source: 'x', externalId: 1, type: 'bug', title: ' hola ' });
  assert.equal(s.title, 'hola');
  assert.equal(s.externalId, '1');
  assert.throws(() => {
    // @ts-expect-error la senal es de solo lectura: el compilador ya lo impide
    s.title = 'otro';
  }, TypeError);
});

test('parseEnv ignora comentarios y quita comillas', () => {
  const vars = parseEnv('# nota\nA=1\nB="dos"\n\nC = tres\nsinigual\n');
  assert.deepEqual(vars, { A: '1', B: 'dos', C: 'tres' });
});

test('issueToSignal marca como bug los tickets con etiqueta Bug', () => {
  const s = issueToSignal(issue({ labels: { nodes: [{ name: 'Bug' }] } }));
  assert.equal(s.type, 'bug');
  assert.equal(s.externalId, 'SOF-7');
});

test('issueToSignal usa feedback por defecto y tolera descripcion nula', () => {
  const s = issueToSignal(issue({ description: null }));
  assert.equal(s.type, 'feedback');
  assert.equal(s.detail, '');
});

test('fetchBacklogSignals excluye los tickets de la fabrica (evita bucles)', async () => {
  const nodes = [
    issue({ identifier: 'SOF-1' }),
    issue({ identifier: 'SOF-2', labels: { nodes: [{ name: 'Fábrica' }] } }),
  ];
  const signals = await fetchBacklogSignals({ apiKey: 'k', teamKey: 'SOF', fetchImpl: fakeFetch(nodes) });
  assert.deepEqual(signals.map((s) => s.externalId), ['SOF-1']);
});

test('fetchBacklogSignals envia la clave solo en la cabecera Authorization', async () => {
  let captured: { url: string; init: Parameters<FetchLike>[1] } | undefined;
  const fetchImpl: FetchLike = async (url, init) => {
    captured = { url, init };
    return { ok: true, status: 200, json: async () => ({ data: { issues: { nodes: [] } } }) };
  };
  await fetchBacklogSignals({ apiKey: 'secreto', teamKey: 'SOF', fetchImpl });
  assert.ok(captured);
  assert.equal(captured.init.headers.Authorization, 'secreto');
  assert.ok(!captured.init.body.includes('secreto'));
});

test('fetchBacklogSignals falla con claridad ante errores de Linear', async () => {
  await assert.rejects(
    fetchBacklogSignals({ apiKey: 'k', teamKey: 'SOF', fetchImpl: fakeFetch([], { ok: false, status: 401 }) }),
    /401/,
  );
  await assert.rejects(
    fetchBacklogSignals({ apiKey: 'k', teamKey: 'SOF', fetchImpl: fakeFetch([], { errors: [{ message: 'boom' }] }) }),
    /boom/,
  );
  await assert.rejects(fetchBacklogSignals({ apiKey: undefined, teamKey: 'SOF' }), /LINEAR_API_KEY/);
});
