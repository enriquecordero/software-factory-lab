// Convierte las senales nuevas en tickets de Triage en Linear.
// Por defecto NO crea nada (simulacion). Para crear: npm run triage -- --apply
import { loadEnv } from '../src/factory/env.ts';
import { runTriage } from '../src/factory/triage.ts';

const apply = process.argv.includes('--apply');
const env = loadEnv();

const result = await runTriage({
  apiKey: env.LINEAR_API_KEY,
  teamKey: env.LINEAR_TEAM_KEY ?? 'SOF',
  apply,
});

console.log(`Senales: ${result.signals} | ya en la fabrica: ${result.skipped} | nuevas: ${result.drafts.length}`);

if (!apply) {
  for (const d of result.drafts) {
    console.log(`\n  SE CREARIA en Triage: ${d.title}`);
    console.log(`  etiquetas: ${d.labelNames.join(', ')}`);
  }
  console.log(result.drafts.length ? '\nSimulacion: no se creo nada. Usa --apply para crear.' : '\nNada que crear.');
} else {
  for (const i of result.created) console.log(`  creado ${i.identifier} [${i.state.name}] ${i.title}\n    ${i.url}`);
  console.log(`\n${result.created.length} ticket(s) creados.`);
}
