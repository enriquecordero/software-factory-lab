// Escribe la spec de los tickets "Accepted" de la fabrica.
// Por defecto NO llama a Claude ni escribe en Linear (simulacion).
// Para ejecutarlo de verdad: npm run spec -- --apply
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../src/factory/env.ts';
import { runSpecs } from '../src/factory/spec.ts';

const apply = process.argv.includes('--apply');
const env = loadEnv();
const repoDir = fileURLToPath(new URL('..', import.meta.url));

const r = await runSpecs({
  apiKey: env.LINEAR_API_KEY,
  teamKey: env.LINEAR_TEAM_KEY ?? 'SOF',
  repoDir,
  apply,
});

console.log(`Accepted: ${r.accepted} | ya con spec: ${r.skipped} | pendientes: ${r.pending.length}`);
for (const p of r.pending) console.log(`  ${apply ? 'procesado' : 'SE ESCRIBIRIA spec para'} ${p.identifier} ${p.title}`);
for (const w of r.written) console.log(`  spec escrita en ${w.identifier}\n    ${w.url}`);
for (const f of r.failed) console.log(`  FALLO ${f.identifier}: ${f.error}`);
if (!apply && r.pending.length) console.log('\nSimulacion: no se llamo a Claude ni se escribio nada. Usa --apply.');
if (r.failed.length) process.exitCode = 1;
