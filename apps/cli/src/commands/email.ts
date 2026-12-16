import { getFlag } from '../args.js';
import { printErr, println } from '../io.js';

/**
 * Lightweight Mailpit/Mailhog check (default-off engine helper).
 */
export async function cmdEmail(argv: string[]): Promise<number> {
  const base =
    getFlag(argv, 'url') ??
    process.env.UQE_MAIL_URL ??
    'http://127.0.0.1:8025';
  const contains = getFlag(argv, 'contains');
  const api = `${base.replace(/\/$/, '')}/api/v1/messages`;

  println(`Email API: ${api}`);
  try {
    const res = await fetch(api);
    if (!res.ok) {
      printErr(`Mail server responded HTTP ${res.status}`);
      return 1;
    }
    const data = (await res.json()) as {
      messages?: Array<{ Subject?: string; Snippet?: string }>;
      total?: number;
    };
    const messages = data.messages ?? [];
    println(`Messages: ${data.total ?? messages.length}`);
    for (const msg of messages.slice(0, 10)) {
      println(`  - ${msg.Subject ?? '(no subject)'} — ${msg.Snippet ?? ''}`);
    }
    if (contains) {
      const hit = messages.some(
        (m) =>
          (m.Subject ?? '').includes(contains) || (m.Snippet ?? '').includes(contains),
      );
      if (!hit) {
        printErr(`No message containing: ${contains}`);
        return 1;
      }
      println(`Matched: ${contains}`);
    }
    return 0;
  } catch (cause) {
    printErr(
      `Mail server unreachable (${cause instanceof Error ? cause.message : String(cause)}). Start Mailpit/Mailhog or set --url.`,
    );
    return 1;
  }
}
