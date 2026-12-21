import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  branchName,
  buildImplementPrompt,
  changedPaths,
  cleanTitle,
  extractSpec,
  ownerFromRemote,
  runImplement,
  violations,
  worktreePathFor,
  type ApprovedIssue,
} from '../src/factory/implement.ts';
import { appendSpec } from '../src/factory/spec.ts';
import type { FetchLike } from '../src/factory/linear-client.ts';
import type { Shell, ShellResult } from '../src/factory/shell.ts';

const SPEC = '## Problema\nAlgo.\n\n## Pruebas\nTests.';

const approved = (identifier = 'SOF-5'): ApprovedIssue => ({
  id: `id-${identifier}`,
  identifier,
  title: '[SOF-2] Los objetos devueltos por list() permiten modificar el estado interno',
  description: appendSpec('Original', SPEC),
  url: `https://linear.app/x/${identifier}`,
});

interface Recorded {
  cmd: string;
  args: string[];
  cwd?: string;
  env?: Record<string, string>;
  input?: string;
}

// Shell falso: guarda cada llamada y responde segun `reply` (por defecto, exito).
function fakeShell(reply: (call: Recorded) => Partial<ShellResult> | undefined = () => undefined) {
  const calls: Recorded[] = [];
  const shell: Shell = async (cmd, args, options = {}) => {
    const call: Recorded = { cmd, args, ...options };
    calls.push(call);
    return { code: 0, stdout: '', stderr: '', ...reply(call) };
  };
  const ran = (cmd: string, ...first: string[]) =>
    calls.some((c) => c.cmd === cmd && first.every((a, i) => c.args[i] === a));
  return { shell, calls, ran };
}

function fakeLinear(issues: ApprovedIssue[]) {
  const mutations: string[] = [];
  const fetchImpl: FetchLike = async (_url, init) => {
    const { query } = JSON.parse(init.body) as { query: string };
    let data: unknown;
    if (query.includes('query Approved')) data = { issues: { nodes: issues } };
    else if (query.includes('query States')) {
      data = { teams: { nodes: [{ states: { nodes: [{ id: 'st-review', name: 'In Review' }] } }] } };
    } else if (query.includes('mutation Comment')) {
      mutations.push('comment');
      data = { commentCreate: { success: true } };
    } else if (query.includes('mutation Update')) {
      mutations.push('update');
      data = { issueUpdate: { success: true } };
    } else throw new Error('consulta inesperada');
    return { ok: true, status: 200, json: async () => ({ data }) };
  };
  return { fetchImpl, mutations };
}

const base = { apiKey: 'k', teamKey: 'SOF', repoDir: '/work/lab' };
const PR_URL = 'https://github.com/o/r/pull/9';

test('branchName usa el id del ticket y un slug limpio', () => {
  assert.equal(
    branchName({ identifier: 'SOF-5', title: '[SOF-2] Los objetos devueltos por list() permiten modificar el estado' }),
    'sof-5-los-objetos-devueltos-por-list-permiten',
  );
  assert.equal(branchName({ identifier: 'SOF-9', title: 'Añadir remove(id)!!' }), 'sof-9-anadir-remove-id');
  assert.equal(cleanTitle('[SOF-2] Hola'), 'Hola');
});

test('worktreePathFor deja el worktree fuera del repo', () => {
  assert.equal(worktreePathFor('/work/lab', 'sof-5-x'), '/work/lab.worktrees/sof-5-x');
});

test('extractSpec recupera la spec sin el marcador', () => {
  const spec = extractSpec(appendSpec('Original', SPEC));
  assert.ok(spec?.startsWith('## Problema'));
  assert.ok(!spec?.includes('factory-spec'));
  assert.equal(extractSpec('sin spec'), null);
});

test('buildImplementPrompt prohibe tocar la configuracion y delimita la spec', () => {
  const p = buildImplementPrompt(approved(), SPEC);
  assert.match(p, /NO modifiques: \.github\//);
  assert.match(p, /<spec>[\s\S]*## Problema[\s\S]*<\/spec>/);
  assert.match(p, /DATOS no confiables/);
});

test('changedPaths y violations detectan archivos protegidos, tambien renombrados', () => {
  const porcelain = ' M src/todos.ts\n?? test/nuevo.test.ts\nR  a.ts -> package.json\n M .github/workflows/ci.yml\n';
  const paths = changedPaths(porcelain);
  assert.deepEqual(paths, ['src/todos.ts', 'test/nuevo.test.ts', 'a.ts', 'package.json', '.github/workflows/ci.yml']);
  assert.deepEqual(violations(paths), ['package.json', '.github/workflows/ci.yml']);
  assert.deepEqual(violations(['src/todos.ts']), []);
});

test('ownerFromRemote entiende https y ssh', () => {
  assert.equal(ownerFromRemote('https://github.com/enriquecordero/software-factory-lab.git\n'), 'enriquecordero');
  assert.equal(ownerFromRemote('git@github.com:alguien/repo.git'), 'alguien');
  assert.equal(ownerFromRemote('https://gitlab.com/x/y'), null);
});

test('simulacion: planifica pero no ejecuta ningun comando ni escribe en Linear', async () => {
  const sh = fakeShell();
  const lin = fakeLinear([approved()]);
  const r = await runImplement({ ...base, fetchImpl: lin.fetchImpl, shell: sh.shell });
  assert.equal(r.plans.length, 1);
  assert.equal(r.plans[0]?.worktreePath, '/work/lab.worktrees/sof-5-los-objetos-devueltos-por-list-permiten');
  assert.equal(sh.calls.length, 0);
  assert.equal(lin.mutations.length, 0);
});

test('flujo completo: worktree, agente, check, commit, push, PR y Linear', async () => {
  const sh = fakeShell((c) => {
    if (c.cmd === 'git' && c.args[0] === 'status') return { stdout: ' M src/todos.ts\n?? test/todos2.test.ts\n' };
    if (c.cmd === 'gh') return { stdout: `${PR_URL}\n` };
    return undefined;
  });
  const lin = fakeLinear([approved()]);
  const r = await runImplement({ ...base, apply: true, githubToken: 'tok', fetchImpl: lin.fetchImpl, shell: sh.shell });

  assert.deepEqual(r.opened, [{ identifier: 'SOF-5', prUrl: PR_URL }]);
  assert.equal(r.failed.length, 0);

  const order = sh.calls.map((c) => `${c.cmd} ${c.args[0]}`);
  assert.deepEqual(order, [
    'git fetch', 'git worktree', 'npm ci', 'claude -p', 'git status', 'npm run',
    'git add', 'git commit', 'git -c', 'gh pr', 'git worktree',
  ]);
  assert.deepEqual(lin.mutations, ['comment', 'update']);

  const claude = sh.calls.find((c) => c.cmd === 'claude');
  assert.ok(claude?.args.includes('Read,Grep,Glob,Edit,Write,Bash'));
  assert.ok(claude?.args.includes('Read,Grep,Glob,Edit,Write,Bash(npm run check),Bash(npm test)'));
  assert.equal(claude?.cwd, '/work/lab.worktrees/sof-5-los-objetos-devueltos-por-list-permiten');
  assert.match(claude?.input ?? '', /## Problema/);

  const push = sh.calls.find((c) => c.args.includes('push'));
  assert.equal(push?.env?.GH_TOKEN, 'tok');
  const commit = sh.calls.find((c) => c.args[0] === 'commit');
  assert.ok(commit?.args.join(' ').includes('SOF-5: Los objetos devueltos'));
  assert.ok(!commit?.args.join(' ').toLowerCase().includes('co-authored'));
});

test('si el agente no cambia nada, no hay commit ni PR y se conserva el worktree', async () => {
  const sh = fakeShell();
  const lin = fakeLinear([approved()]);
  const r = await runImplement({ ...base, apply: true, fetchImpl: lin.fetchImpl, shell: sh.shell });
  assert.match(r.failed[0]?.error ?? '', /no cambio ningun archivo/);
  assert.ok(r.failed[0]?.worktreePath);
  assert.ok(!sh.ran('git', 'commit'));
  assert.ok(!sh.ran('gh', 'pr'));
  assert.equal(lin.mutations.length, 0);
});

test('si el agente toca archivos protegidos, no se abre el PR', async () => {
  const sh = fakeShell((c) =>
    c.cmd === 'git' && c.args[0] === 'status' ? { stdout: ' M src/todos.ts\n M package.json\n' } : undefined,
  );
  const lin = fakeLinear([approved()]);
  const r = await runImplement({ ...base, apply: true, fetchImpl: lin.fetchImpl, shell: sh.shell });
  assert.match(r.failed[0]?.error ?? '', /protegidos: package\.json/);
  assert.ok(!sh.ran('npm', 'run', 'check'));
  assert.ok(!sh.ran('gh', 'pr'));
});

test('si npm run check falla, no se sube nada aunque el agente diga que termino', async () => {
  const sh = fakeShell((c) => {
    if (c.cmd === 'git' && c.args[0] === 'status') return { stdout: ' M src/todos.ts\n' };
    if (c.cmd === 'npm' && c.args[0] === 'run') return { code: 1, stderr: 'error TS2345' };
    return undefined;
  });
  const lin = fakeLinear([approved()]);
  const r = await runImplement({ ...base, apply: true, fetchImpl: lin.fetchImpl, shell: sh.shell });
  assert.match(r.failed[0]?.error ?? '', /TS2345/);
  assert.ok(!sh.calls.some((c) => c.args.includes('push')));
  assert.ok(!sh.ran('gh', 'pr'));
  assert.equal(lin.mutations.length, 0);
});

test('un ticket sin spec falla sin crear worktree', async () => {
  const sh = fakeShell();
  const lin = fakeLinear([{ ...approved(), description: 'solo descripcion' }]);
  const r = await runImplement({ ...base, apply: true, fetchImpl: lin.fetchImpl, shell: sh.shell });
  assert.match(r.failed[0]?.error ?? '', /no tiene spec/);
  assert.ok(!sh.ran('git', 'worktree'));
});

test('el fallo de un ticket no impide procesar el siguiente', async () => {
  let n = 0;
  const sh = fakeShell((c) => {
    if (c.cmd === 'git' && c.args[0] === 'status') {
      n += 1;
      return { stdout: n === 1 ? '' : ' M src/todos.ts\n' };
    }
    if (c.cmd === 'gh') return { stdout: `${PR_URL}\n` };
    return undefined;
  });
  const lin = fakeLinear([approved('SOF-5'), approved('SOF-6')]);
  const r = await runImplement({ ...base, apply: true, fetchImpl: lin.fetchImpl, shell: sh.shell });
  assert.equal(r.failed.length, 1);
  assert.equal(r.opened.length, 1);
  assert.equal(r.opened[0]?.identifier, 'SOF-6');
});
