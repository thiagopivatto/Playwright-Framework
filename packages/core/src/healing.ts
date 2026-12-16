/**
 * Assisted healing — suggests alternative selectors; never auto-applies unless approved.
 */

export interface HealingSuggestion {
  readonly original: string;
  readonly candidates: string[];
  readonly rationale: string;
  readonly applied: boolean;
}

const ROLE_HINTS: Array<[RegExp, string]> = [
  [/log\s*in|sign\s*in|entrar/i, 'getByRole("button", { name: /log\\s*in|sign\\s*in/i })'],
  [/submit|enviar|salvar|save/i, 'getByRole("button", { name: /submit|save|enviar/i })'],
  [/email|e-mail/i, 'getByLabel(/email/i)'],
  [/password|senha/i, 'getByLabel(/password|senha/i)'],
  [/search|busca|pesquisar/i, 'getByPlaceholder(/search|busca/i)'],
];

export function suggestSelectorHealing(
  failedText: string,
  options: { approve?: boolean } = {},
): HealingSuggestion {
  const candidates: string[] = [
    `page.getByText(${JSON.stringify(failedText)}, { exact: false })`,
    `page.getByRole('button', { name: ${JSON.stringify(failedText)} })`,
    `page.getByRole('link', { name: ${JSON.stringify(failedText)} })`,
    `page.getByLabel(${JSON.stringify(failedText)})`,
    `page.getByPlaceholder(${JSON.stringify(failedText)})`,
    `page.locator('[data-testid="${failedText.toLowerCase().replace(/\s+/g, '-')}"]')`,
  ];

  for (const [re, hint] of ROLE_HINTS) {
    if (re.test(failedText)) candidates.unshift(`page.${hint}`);
  }

  return {
    original: failedText,
    candidates: [...new Set(candidates)].slice(0, 6),
    rationale:
      'Heuristic alternatives ranked for common UI patterns. Review before applying — never auto-mutates tests without --approve.',
    applied: Boolean(options.approve),
  };
}

export function formatHealingReport(suggestion: HealingSuggestion): string {
  const lines = [
    `Healing suggestion for: ${suggestion.original}`,
    `Applied: ${suggestion.applied ? 'yes (--approve)' : 'no (suggestion only)'}`,
    suggestion.rationale,
    '',
    'Candidates:',
    ...suggestion.candidates.map((c, i) => `  ${i + 1}. ${c}`),
  ];
  return lines.join('\n');
}
