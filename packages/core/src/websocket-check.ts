/**
 * Minimal WebSocket/SSE smoke helpers (optional real-time checks).
 * Uses undici/WebSocket when available in Node 20+.
 */

export async function checkWebSocket(
  url: string,
  options: { timeoutMs?: number; expectMessageIncludes?: string } = {},
): Promise<{ ok: boolean; message: string }> {
  const timeoutMs = options.timeoutMs ?? 5000;
  const WS = (globalThis as { WebSocket?: typeof WebSocket }).WebSocket;
  if (!WS) {
    return { ok: false, message: 'WebSocket not available in this Node runtime' };
  }

  return await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        socket.close();
      } catch {
        // ignore
      }
      resolve({ ok: false, message: `Timeout after ${timeoutMs}ms` });
    }, timeoutMs);

    let socket: WebSocket;
    try {
      socket = new WS(url);
    } catch (cause) {
      clearTimeout(timer);
      resolve({
        ok: false,
        message: cause instanceof Error ? cause.message : String(cause),
      });
      return;
    }

    socket.addEventListener('open', () => {
      if (!options.expectMessageIncludes) {
        clearTimeout(timer);
        socket.close();
        resolve({ ok: true, message: 'Connected' });
      }
    });

    socket.addEventListener('message', (event) => {
      const data = String(event.data);
      if (
        !options.expectMessageIncludes ||
        data.includes(options.expectMessageIncludes)
      ) {
        clearTimeout(timer);
        socket.close();
        resolve({ ok: true, message: data.slice(0, 200) });
      }
    });

    socket.addEventListener('error', () => {
      clearTimeout(timer);
      resolve({ ok: false, message: 'WebSocket error' });
    });
  });
}

export async function checkSse(
  url: string,
  options: { timeoutMs?: number; expectIncludes?: string } = {},
): Promise<{ ok: boolean; message: string }> {
  const timeoutMs = options.timeoutMs ?? 5000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { accept: 'text/event-stream' },
      signal: controller.signal,
    });
    if (!res.ok || !res.body) {
      return { ok: false, message: `HTTP ${res.status}` };
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    while (buf.length < 4096) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      if (options.expectIncludes && buf.includes(options.expectIncludes)) {
        return { ok: true, message: buf.slice(0, 200) };
      }
      if (!options.expectIncludes && buf.length > 0) {
        return { ok: true, message: buf.slice(0, 200) };
      }
    }
    return {
      ok: Boolean(buf) && (!options.expectIncludes || buf.includes(options.expectIncludes)),
      message: buf.slice(0, 200) || 'empty stream',
    };
  } catch (cause) {
    return { ok: false, message: cause instanceof Error ? cause.message : String(cause) };
  } finally {
    clearTimeout(timer);
  }
}
