// Una "senal" es la unidad comun de entrada a la fabrica, venga de donde venga
// (backlog de Linear, errores de produccion, mensajes, etc.).

export const SIGNAL_TYPES = ['bug', 'runtime-error', 'maintenance', 'feedback'];

export function createSignal({ source, externalId, type, title, detail = '', url = null }) {
  if (!source) throw new Error('La senal necesita un origen (source)');
  if (!externalId) throw new Error('La senal necesita un identificador externo');
  if (!SIGNAL_TYPES.includes(type)) {
    throw new Error(`Tipo de senal no valido: ${type}`);
  }
  if (typeof title !== 'string' || title.trim() === '') {
    throw new Error('La senal necesita un titulo');
  }
  return Object.freeze({
    source,
    externalId: String(externalId),
    type,
    title: title.trim(),
    detail,
    url,
  });
}
