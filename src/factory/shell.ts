import { spawn } from 'node:child_process';

// Abstraccion minima para lanzar procesos. Los modulos de la fabrica la reciben
// por parametro, asi los tests pueden sustituirla por una falsa.

export interface ShellOptions {
  cwd?: string;
  input?: string;
  env?: Record<string, string>;
  timeoutMs?: number;
}

export interface ShellResult {
  code: number;
  stdout: string;
  stderr: string;
}

export type Shell = (cmd: string, args: string[], options?: ShellOptions) => Promise<ShellResult>;

// No usa una shell: los argumentos viajan tal cual, sin interpretacion.
export const realShell: Shell = (cmd, args, { cwd, input, env, timeoutMs = 600_000 } = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error(`${cmd} supero ${timeoutMs / 1000}s`));
    }, timeoutMs);
    child.stdout.on('data', (d: Buffer) => (stdout += d));
    child.stderr.on('data', (d: Buffer) => (stderr += d));
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, stderr });
    });
    child.stdin.end(input ?? '');
  });
