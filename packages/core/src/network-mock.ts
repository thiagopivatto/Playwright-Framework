import { readFile } from 'node:fs/promises';

export interface HarEntry {
  readonly request: { readonly url: string; readonly method: string };
  readonly response: {
    readonly status: number;
    readonly content?: { readonly text?: string; readonly mimeType?: string };
  };
}

export interface HarFile {
  readonly log: { readonly entries: HarEntry[] };
}

/** Load a HAR file for offline replay (Playwright route handlers can use findHarResponse). */
export async function loadHar(filePath: string): Promise<HarFile> {
  return JSON.parse(await readFile(filePath, 'utf8')) as HarFile;
}

export function findHarResponse(
  har: HarFile,
  method: string,
  url: string,
): { status: number; body: string; contentType: string } | undefined {
  const entry = har.log.entries.find(
    (e) =>
      e.request.method.toUpperCase() === method.toUpperCase() &&
      (e.request.url === url || e.request.url.includes(url) || url.includes(e.request.url)),
  );
  if (!entry) return undefined;
  return {
    status: entry.response.status,
    body: entry.response.content?.text ?? '',
    contentType: entry.response.content?.mimeType ?? 'application/json',
  };
}
