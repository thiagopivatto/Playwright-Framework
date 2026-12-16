export function getFlag(argv: string[], name: string): string | undefined {
  const long = `--${name}`;
  const index = argv.indexOf(long);
  if (index === -1) {
    return undefined;
  }
  return argv[index + 1];
}

export function hasFlag(argv: string[], name: string): boolean {
  return argv.includes(`--${name}`);
}

export function positional(argv: string[], start = 0): string[] {
  const result: string[] = [];
  for (let i = start; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token) continue;
    if (token.startsWith('--')) {
      // skip flag and its value when present
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        i += 1;
      }
      continue;
    }
    result.push(token);
  }
  return result;
}
