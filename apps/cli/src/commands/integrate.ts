import { listIntegrationStatus } from '@uqe/integrations';
import { println } from '../io.js';

export async function cmdIntegrate(argv: string[]): Promise<number> {
  const sub = argv[0] ?? 'status';
  if (sub !== 'status') {
    println(`Unknown integrate subcommand: ${sub}`);
    println('Use: uqe integrate status');
    return 2;
  }

  println('Integrations');
  println('────────────');
  for (const row of listIntegrationStatus()) {
    println(`${row.id.padEnd(16)} ${row.status.padEnd(16)} ${row.category}`);
    println(`  ${row.notes}`);
  }
  return 0;
}
