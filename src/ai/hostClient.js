/**
 * Client connector for Plan 2's $0 Vercel serverless LLM co-host route (/api/host).
 * Avoids firing 404 requests on static hosts (localhost Vite dev or GitHub Pages)
 * unless explicitly enabled or running from a root Vercel origin.
 */

let serverRouteDisabled = false;

export function canUseHostApi() {
  if (serverRouteDisabled || typeof window === "undefined") return false;
  if (import.meta.env?.VITE_HOST_API_URL) return true;
  if (window.__ENABLE_HOST_API__) return true;
  const host = window.location.hostname || "";
  const isLocal = host === "localhost" || host === "127.0.0.1";
  const isGitHubPages = host.endsWith("github.io");
  return import.meta.env.PROD && !isLocal && !isGitHubPages;
}

async function readSseStream(res, onToken) {
  const reader = res.body?.getReader?.();
  if (!reader) return null;

  const decoder = new TextDecoder();
  let buffer = "";
  let accumulated = "";
  let finalPayload = null;

  const processLine = (rawLine) => {
    const line = rawLine.replace(/\r$/, "").trim();
    if (!line || !line.startsWith("data:")) return;
    const jsonStr = line.slice(5).trim();
    if (!jsonStr || jsonStr === "[DONE]") return;

    let payload;
    try {
      payload = JSON.parse(jsonStr);
    } catch {
      return;
    }

    if (typeof payload.token === "string") {
      accumulated += payload.token;
      if (typeof onToken === "function") {
        onToken(accumulated);
      }
    }

    if (payload.done) {
      if (payload.ok === false) {
        finalPayload = null;
      } else {
        const reply =
          typeof payload.reply === "string" ? payload.reply : accumulated;
        finalPayload = {
          ok: payload.ok ?? true,
          provider: payload.provider,
          reply,
          action: payload.action || { type: "none" },
        };
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer +=
      typeof value === "string"
        ? value
        : decoder.decode(value, { stream: true });

    let newlineIdx;
    while ((newlineIdx = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, newlineIdx);
      buffer = buffer.slice(newlineIdx + 1);
      processLine(line);
    }
  }

  // Flush any multi-byte UTF-8 tail and final line lacking a trailing newline at EOF
  buffer += decoder.decode();
  if (buffer.trim()) {
    for (const line of buffer.split("\n")) {
      processLine(line);
    }
  }

  return finalPayload?.reply ? finalPayload : null;
}

export async function callHostApi({
  mode,
  message,
  viewportContext,
  corpusContext,
  stream = false,
  onToken,
} = {}) {
  if (!canUseHostApi()) return null;

  const endpoint = import.meta.env?.VITE_HOST_API_URL || "/api/host";
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5500);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: stream ? "text/event-stream, application/json" : "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        mode,
        message,
        viewportContext,
        corpusContext,
        stream: Boolean(stream),
      }),
    });

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (!res.ok) {
      serverRouteDisabled = true;
      return null;
    }

    if (contentType.includes("text/event-stream")) {
      return await readSseStream(res, onToken);
    }

    if (!contentType.includes("application/json")) {
      serverRouteDisabled = true;
      return null;
    }

    const data = await res.json();
    if (!data?.ok) return null;
    return data;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}
