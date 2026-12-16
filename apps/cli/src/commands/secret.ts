import {
  deleteSecret,
  ensureSecretsDir,
  listSecrets,
  readSecret,
  writeSecret,
} from '@uqe/security';
import { getFlag, hasFlag } from '../args.js';
import { printErr, println } from '../io.js';
import { activeProjectRoot } from '../project-root.js';

export async function cmdSecret(argv: string[]): Promise<number> {
  const sub = argv[0] ?? 'list';
  const projectRoot = await activeProjectRoot();
  await ensureSecretsDir(projectRoot);

  if (sub === 'list' || sub === 'ls') {
    const secrets = await listSecrets(projectRoot);
    if (secrets.length === 0) {
      println('No secrets in .uqe/secrets/');
      return 0;
    }
    println('Secrets (values hidden)');
    for (const s of secrets) {
      println(`  ${s.name}  (${s.bytes} bytes)`);
    }
    return 0;
  }

  if (sub === 'set' || sub === 'put') {
    const name = argv[1] ?? getFlag(argv, 'name');
    const value =
      getFlag(argv, 'value') ??
      (argv[2] && !argv[2].startsWith('--') ? argv[2] : undefined) ??
      process.env.UQE_SECRET_VALUE;
    if (!name || value === undefined) {
      printErr('Usage: uqe secret set <name> --value <secret>');
      printErr('   or: uqe secret set <name> <value>');
      printErr('   or: UQE_SECRET_VALUE=… uqe secret set <name>');
      return 2;
    }
    await writeSecret(projectRoot, name, value);
    println(`Secret saved: ${name}`);
    println('Path: .uqe/secrets/ (gitignored)');
    return 0;
  }

  if (sub === 'get') {
    const name = argv[1] ?? getFlag(argv, 'name');
    if (!name) {
      printErr('Usage: uqe secret get <name> [--reveal]');
      return 2;
    }
    const value = await readSecret(projectRoot, name);
    if (value === undefined) {
      printErr(`Secret not found: ${name}`);
      return 1;
    }
    if (hasFlag(argv, 'reveal')) {
      println(value);
    } else {
      println(`${name}=•••••••• (${value.length} chars)  — pass --reveal to print`);
    }
    return 0;
  }

  if (sub === 'delete' || sub === 'rm' || sub === 'remove') {
    const name = argv[1] ?? getFlag(argv, 'name');
    if (!name) {
      printErr('Usage: uqe secret delete <name>');
      return 2;
    }
    const ok = await deleteSecret(projectRoot, name);
    if (!ok) {
      printErr(`Secret not found: ${name}`);
      return 1;
    }
    println(`Secret deleted: ${name}`);
    return 0;
  }

  printErr('Usage: uqe secret list|set|get|delete');
  return 2;
}
