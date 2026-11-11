import { spawn } from 'node:child_process';
import { BackupError } from '../domain/errors.js';

const MAX_OUTPUT = 64 * 1024;
const activeChildren = new Set<ReturnType<typeof spawn>>();

export function terminateActiveCommands(): void {
  for (const child of activeChildren) {
    child.kill('SIGTERM');
    const timer = setTimeout(() => child.kill('SIGKILL'), 2_000);
    timer.unref();
  }
}

export interface CommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export interface RunCommandOptions {
  env?: Record<string, string>;
  timeoutMs?: number;
  redact?: (value: string) => string;
  outputLimitBytes?: number;
}

function appendBounded(existing: Buffer<ArrayBufferLike>, chunk: Buffer<ArrayBufferLike>, maximum: number): Buffer<ArrayBufferLike> {
  if (existing.length >= maximum) return existing;
  return Buffer.concat([existing, chunk.subarray(0, maximum - existing.length)]);
}

export async function runCommand(command: string, args: readonly string[], options: RunCommandOptions = {}): Promise<CommandResult> {
  const outputLimit = Math.min(64 * 1024 * 1024, Math.max(MAX_OUTPUT, options.outputLimitBytes ?? MAX_OUTPUT));
  const environment: NodeJS.ProcessEnv = {
    PATH: process.env.PATH ?? '/usr/local/bin:/usr/bin:/bin',
    LANG: 'C.UTF-8',
    LC_ALL: 'C.UTF-8',
    ...options.env
  };
  return await new Promise((resolve, reject) => {
    const child = spawn(command, [...args], { env: environment, stdio: ['ignore', 'pipe', 'pipe'], shell: false });
    activeChildren.add(child);
    let stdout: Buffer<ArrayBufferLike> = Buffer.alloc(0);
    let stderr: Buffer<ArrayBufferLike> = Buffer.alloc(0);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 2_000).unref();
    }, options.timeoutMs ?? 300_000);
    timer.unref();
    child.stdout.on('data', (chunk: Buffer) => { stdout = appendBounded(stdout, chunk, outputLimit); });
    child.stderr.on('data', (chunk: Buffer) => { stderr = appendBounded(stderr, chunk, MAX_OUTPUT); });
    child.once('error', (error) => {
      activeChildren.delete(child);
      clearTimeout(timer);
      reject(new BackupError('DEPENDENCY_UNAVAILABLE', 3, `cannot execute ${command}: ${error.message}`, 'preflight'));
    });
    child.once('close', (code, signal) => {
      activeChildren.delete(child);
      clearTimeout(timer);
      const redact = options.redact ?? ((value: string) => value);
      const result = {
        stdout: redact(stdout.toString('utf8')),
        stderr: redact(stderr.toString('utf8')),
        exitCode: code ?? (signal ? 128 : 1)
      };
      if (timedOut) reject(new BackupError('COMMAND_TIMEOUT', 3, `${command} exceeded its deadline`, 'runtime'));
      else resolve(result);
    });
  });
}
