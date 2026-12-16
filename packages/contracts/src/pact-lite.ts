import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface PactInteraction {
  readonly description: string;
  readonly request: {
    readonly method: string;
    readonly path: string;
    readonly body?: unknown;
  };
  readonly response: {
    readonly status: number;
    readonly body?: unknown;
  };
}

export interface PactFile {
  readonly consumer: string;
  readonly provider: string;
  readonly interactions: PactInteraction[];
}

export function pactPath(projectRoot: string, consumer: string, provider: string): string {
  return path.join(projectRoot, '.uqe', 'contracts', `${consumer}-${provider}.json`);
}

export async function writePact(
  projectRoot: string,
  pact: PactFile,
): Promise<string> {
  const file = pactPath(projectRoot, pact.consumer, pact.provider);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(pact, null, 2)}\n`, 'utf8');
  return file;
}

export async function readPact(
  projectRoot: string,
  consumer: string,
  provider: string,
): Promise<PactFile | undefined> {
  try {
    return JSON.parse(await readFile(pactPath(projectRoot, consumer, provider), 'utf8')) as PactFile;
  } catch {
    return undefined;
  }
}

/** Verify provider responses against stored consumer interactions (HTTP). */
export async function verifyPact(
  baseUrl: string,
  pact: PactFile,
): Promise<{ ok: boolean; failures: string[] }> {
  const failures: string[] = [];
  for (const ix of pact.interactions) {
    const url = new URL(ix.request.path, baseUrl).toString();
    try {
      const res = await fetch(url, {
        method: ix.request.method,
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        ...(ix.request.body !== undefined
          ? { body: JSON.stringify(ix.request.body) }
          : {}),
      });
      if (res.status !== ix.response.status) {
        failures.push(
          `${ix.description}: expected status ${ix.response.status}, got ${res.status}`,
        );
      }
    } catch (cause) {
      failures.push(
        `${ix.description}: ${cause instanceof Error ? cause.message : String(cause)}`,
      );
    }
  }
  return { ok: failures.length === 0, failures };
}

export function fingerprintInteraction(ix: PactInteraction): string {
  return createHash('sha256').update(JSON.stringify(ix)).digest('hex').slice(0, 16);
}
