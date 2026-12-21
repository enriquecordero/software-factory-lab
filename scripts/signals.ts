// Imprime las senales que la fabrica ve ahora mismo en el backlog de Linear.
// Uso: npm run signals
import { loadEnv } from '../src/factory/env.ts';
import { fetchBacklogSignals } from '../src/factory/linear.ts';

const env = loadEnv();
const signals = await fetchBacklogSignals({
  apiKey: env.LINEAR_API_KEY,
  teamKey: env.LINEAR_TEAM_KEY ?? 'SOF',
});

if (signals.length === 0) {
  console.log('Sin senales en el backlog.');
} else {
  for (const s of signals) {
    console.log(`[${s.type}] ${s.externalId}  ${s.title}`);
    console.log(`          ${s.url}`);
  }
  console.log(`\n${signals.length} senal(es).`);
}
