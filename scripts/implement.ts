// Implementa los tickets "Spec approved": worktree + agente + PR.
// Por defecto NO hace nada (simulacion). Para ejecutarlo de verdad:
//   npm run implement -- --apply
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../src/factory/env.ts';
import { ownerFromRemote, runImplement } from '../src/factory/implement.ts';
import { realShell } from '../src/factory/shell.ts';

const apply = process.argv.includes('--apply');
const env = loadEnv();
const repoDir = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');

// La cuenta de GitHub sale del remoto del repo; su token se pide a `gh` solo
// para este proceso, sin cambiar la cuenta activa de la maquina.
let githubToken: string | undefined;
if (apply) {
  const remote = await realShell('git', ['remote', 'get-url', 'origin'], { cwd: repoDir });
  const owner = ownerFromRemote(remote.stdout);
  if (!owner) throw new Error('No se pudo deducir la cuenta de GitHub desde el remoto origin');
  const token = await realShell('gh', ['auth', 'token', '--user', owner]);
  if (token.code !== 0) throw new Error(`gh no tiene sesion para la cuenta ${owner}`);
  githubToken = token.stdout.trim();
}

const r = await runImplement({
  apiKey: env.LINEAR_API_KEY,
  teamKey: env.LINEAR_TEAM_KEY ?? 'SOF',
  repoDir,
  apply,
  githubToken,
});

console.log(`Spec approved: ${r.approved}`);
for (const p of r.plans) {
  console.log(`  ${apply ? 'procesado' : 'SE IMPLEMENTARIA'} ${p.identifier} ${p.title}`);
  console.log(`    rama: ${p.branch}\n    worktree: ${p.worktreePath}`);
}
for (const o of r.opened) console.log(`  PR abierto para ${o.identifier}: ${o.prUrl}`);
for (const f of r.failed) console.log(`  FALLO ${f.identifier}: ${f.error}${f.worktreePath ? `\n    worktree para inspeccionar: ${f.worktreePath}` : ''}`);
if (!apply && r.plans.length) console.log('\nSimulacion: no se creo ningun worktree ni PR. Usa --apply.');
if (r.failed.length) process.exitCode = 1;
