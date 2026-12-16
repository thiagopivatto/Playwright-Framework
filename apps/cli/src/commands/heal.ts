import { suggestSelectorHealing, formatHealingReport } from '@uqe/core';
import { getFlag, hasFlag } from '../args.js';
import { printErr, println } from '../io.js';

export async function cmdHeal(argv: string[]): Promise<number> {
  const text = getFlag(argv, 'text') ?? argv.find((a) => !a.startsWith('--'));
  if (!text) {
    printErr('Usage: uqe heal --text "Login" [--approve]');
    return 2;
  }
  const suggestion = suggestSelectorHealing(text, { approve: hasFlag(argv, 'approve') });
  println(formatHealingReport(suggestion));
  if (!hasFlag(argv, 'approve')) {
    println('');
    println('Nothing applied. Re-run with --approve only after reviewing candidates.');
  } else {
    println('');
    println('Approve acknowledged — paste a candidate into your test manually (safe mode).');
  }
  return 0;
}
