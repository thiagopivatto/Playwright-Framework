import { appendFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { EngineExecutionResult } from '@uqe/contracts';

export interface ExecutionHistoryRecord {
  readonly executionId: string;
  readonly engineId: string;
  readonly testId: string;
  readonly testName: string;
  readonly status: string;
  readonly durationMs: number;
  readonly finishedAt: string;
  readonly workingDirectory: string;
  readonly evidence: ReadonlyArray<{ kind: string; uri: string }>;
  readonly error?: string;
}

const HISTORY_DIR = '.uqe/history';
const HISTORY_FILE = 'executions.jsonl';

export function historyFilePath(workingDirectory: string): string {
  return path.join(workingDirectory, HISTORY_DIR, HISTORY_FILE);
}

export async function appendExecutionHistory(
  workingDirectory: string,
  record: ExecutionHistoryRecord,
): Promise<void> {
  const dir = path.join(workingDirectory, HISTORY_DIR);
  await mkdir(dir, { recursive: true });
  await appendFile(historyFilePath(workingDirectory), `${JSON.stringify(record)}\n`, 'utf8');
}

export function toHistoryRecord(input: {
  executionId: string;
  engineId: string;
  testId: string;
  testName: string;
  workingDirectory: string;
  result: EngineExecutionResult;
}): ExecutionHistoryRecord {
  const base: ExecutionHistoryRecord = {
    executionId: input.executionId,
    engineId: input.engineId,
    testId: input.testId,
    testName: input.testName,
    status: input.result.status,
    durationMs: input.result.durationMs,
    finishedAt: new Date().toISOString(),
    workingDirectory: input.workingDirectory,
    evidence: input.result.evidence.map((item) => ({ kind: item.kind, uri: item.uri })),
  };
  if (input.result.error?.message) {
    return { ...base, error: input.result.error.message };
  }
  return base;
}

export async function readExecutionHistory(
  workingDirectory: string,
  limit = 50,
): Promise<ExecutionHistoryRecord[]> {
  try {
    const raw = await readFile(historyFilePath(workingDirectory), 'utf8');
    const lines = raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const records: ExecutionHistoryRecord[] = [];
    for (const line of lines) {
      try {
        records.push(JSON.parse(line) as ExecutionHistoryRecord);
      } catch {
        // skip corrupt lines
      }
    }
    return records.slice(-limit).reverse();
  } catch {
    return [];
  }
}
