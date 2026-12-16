import path from 'node:path';

/**
 * Ensures `target` resolves inside `root`. Throws on path traversal.
 */
export function assertPathInside(root: string, target: string): string {
  const resolvedRoot = path.resolve(root);
  const resolvedTarget = path.resolve(root, target);
  const rootWithSep = resolvedRoot.endsWith(path.sep) ? resolvedRoot : `${resolvedRoot}${path.sep}`;
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(rootWithSep)) {
    throw new Error(`Path escapes allowed root: ${target}`);
  }
  return resolvedTarget;
}

export function isPathInside(root: string, target: string): boolean {
  try {
    assertPathInside(root, target);
    return true;
  } catch {
    return false;
  }
}
