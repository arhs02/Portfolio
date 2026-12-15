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

export async function callHostApi({ mode, message, viewportContext, corpusContext }) {
  if (!canUseHostApi()) return null;

  const endpoint = import.meta.env?.VITE_HOST_API_URL || "/api/host";
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5500);

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        mode,
        message,
        viewportContext,
        corpusContext,
      }),
    });

    clearTimeout(timeoutId);

    const contentType = res.headers.get("content-type") || "";
    if (!res.ok || !contentType.includes("application/json")) {
      serverRouteDisabled = true;
      return null;
    }

    const data = await res.json();
    if (!data?.ok) return null;
    return data;
  } catch {
    return null;
  }
}
