// Una "senal" es la unidad comun de entrada a la fabrica, venga de donde venga
// (backlog de Linear, errores de produccion, mensajes, etc.).

export const SIGNAL_TYPES = ['bug', 'runtime-error', 'maintenance', 'feedback'] as const;
export type SignalType = (typeof SIGNAL_TYPES)[number];

export interface Signal {
  readonly source: string;
  readonly externalId: string;
  readonly type: SignalType;
  readonly title: string;
  readonly detail: string;
  readonly url: string | null;
}

// `type` entra como string: el origen puede ser externo y se valida en ejecucion.
export interface SignalInput {
  source: string;
  externalId: string | number;
  type: string;
  title: string;
  detail?: string;
  url?: string | null;
}

const isSignalType = (type: string): type is SignalType =>
  (SIGNAL_TYPES as readonly string[]).includes(type);

export function createSignal(input: SignalInput): Signal {
  const { source, externalId, type, title, detail = '', url = null } = input;
  if (!source) throw new Error('La senal necesita un origen (source)');
  if (!externalId) throw new Error('La senal necesita un identificador externo');
  if (!isSignalType(type)) {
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
