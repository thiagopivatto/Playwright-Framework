import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

export function println(message: string): void {
  process.stdout.write(`${message}\n`);
}

export function printErr(message: string): void {
  process.stderr.write(`${message}\n`);
}

export async function ask(question: string, fallback?: string): Promise<string> {
  const rl = createInterface({ input, output });
  try {
    const suffix = fallback ? ` [${fallback}]` : '';
    const answer = (await rl.question(`${question}${suffix}: `)).trim();
    if (!answer && fallback !== undefined) {
      return fallback;
    }
    return answer;
  } finally {
    rl.close();
  }
}

export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}
