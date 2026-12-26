import { describe, it, expect, vi, afterEach } from "vitest";
import { askAlterEgo, narrateCheckpoint } from "../src/ai/alterEgoAgent.js";
import { callHostApi } from "../src/ai/hostClient.js";
import { getCheckpointById } from "../src/ai/checkpoints.js";
import hostHandler from "../api/host.js";

function createSseStream(chunks) {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

function createMockRes() {
  const headers = {};
  const written = [];
  const res = {
    statusCode: 200,
    headers,
    written,
    ended: false,
    jsonPayload: null,
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    status(code) {
      res.statusCode = code;
      return res;
    },
    json(payload) {
      res.jsonPayload = payload;
      res.ended = true;
      return res;
    },
    write(chunk) {
      written.push(chunk);
      return true;
    },
    end() {
      res.ended = true;
      return res;
    },
  };
  return res;
}

afterEach(() => {
  delete window.__ENABLE_HOST_API__;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Structured RAG trace in Alter-Ego agent", () => {
  it("returns structured trace with BM25 hits and toolCall for askAlterEgo on localhost", async () => {
    const result = await askAlterEgo("Tell me about DualWield");

    expect(result.trace).toBeDefined();
    expect(result.trace.route).toBe("Local BM25");
    expect(typeof result.trace.latencyMs).toBe("number");
    expect(result.trace.latencyMs).toBeGreaterThanOrEqual(0);
    expect(result.trace.activeCheckpoint).toBeNull();
    expect(Array.isArray(result.trace.retrievedDocs)).toBe(true);
    expect(result.trace.retrievedDocs.length).toBeGreaterThan(0);
    expect(result.trace.retrievedDocs[0].id).toBe("proj-dualwield");
    expect(typeof result.trace.retrievedDocs[0].score).toBe("number");
    expect(typeof result.trace.retrievedDocs[0].preview).toBe("string");
    expect(result.trace.toolCall?.label).toBe("DualWield");
  });

  it("returns structured trace from narrateCheckpoint", async () => {
    const cp = getCheckpointById("proj-dualwield");
    expect(cp).not.toBeNull();

    const result = await narrateCheckpoint(cp, {
      viewportContext: {
        activeCheckpoint: { id: cp.id, kind: cp.kind, entityId: cp.entityId },
      },
    });

    expect(result?.trace).toBeDefined();
    expect(result.trace.route).toBe("Local BM25");
    expect(typeof result.trace.latencyMs).toBe("number");
    expect(result.trace.latencyMs).toBeGreaterThanOrEqual(0);
    expect(result.trace.activeCheckpoint?.id).toBe("proj-dualwield");
    expect(result.trace.retrievedDocs.length).toBeGreaterThan(0);
    expect(result.trace.toolCall?.label).toBe(cp.title);
  });
});

describe("Host client SSE streaming & localhost short-circuit", () => {
  it("short-circuits without invoking fetch on default test/localhost environment", async () => {
    const fetchSpy = vi.fn();
    const onToken = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const res = await callHostApi({
      mode: "chat",
      message: "hi",
      stream: true,
      onToken,
    });

    expect(res).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(onToken).not.toHaveBeenCalled();
  });

  it("streams SSE tokens incrementally via onToken and resolves final done payload when enabled", async () => {
    window.__ENABLE_HOST_API__ = true;
    const onToken = vi.fn();
    const stream = createSseStream([
      'data: {"token":"Hello "}\n\n',
      'data: {"token":"world."}\n\n',
      'data: {"done":true,"provider":"gemini","reply":"Hello world.","action":{"type":"none"}}\n\n',
    ]);

    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      }),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const res = await callHostApi({
      mode: "chat",
      message: "hi",
      stream: true,
      onToken,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [, init] = fetchSpy.mock.calls[0];
    expect(init.headers.Accept).toContain("text/event-stream");
    expect(JSON.parse(init.body).stream).toBe(true);

    expect(onToken).toHaveBeenCalledTimes(2);
    expect(onToken).toHaveBeenNthCalledWith(1, "Hello ");
    expect(onToken).toHaveBeenNthCalledWith(2, "Hello world.");
    expect(res).toEqual({
      ok: true,
      provider: "gemini",
      reply: "Hello world.",
      action: { type: "none" },
    });
  });

  it("flushes trailing SSE buffer cleanly at EOF without a final newline", async () => {
    window.__ENABLE_HOST_API__ = true;
    const onToken = vi.fn();
    const stream = createSseStream([
      'data: {"token":"Hi"}\n\ndata: {"done":',
      'true,"provider":"groq","reply":"Hi","action":{"type":"none"}}',
    ]);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(stream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        }),
      ),
    );

    const res = await callHostApi({
      mode: "chat",
      message: "hi",
      stream: true,
      onToken,
    });

    expect(onToken).toHaveBeenCalledWith("Hi");
    expect(res).toEqual({
      ok: true,
      provider: "groq",
      reply: "Hi",
      action: { type: "none" },
    });
  });

  it("forwards onToken through askAlterEgo and records live route in trace", async () => {
    window.__ENABLE_HOST_API__ = true;
    const onToken = vi.fn();
    const stream = createSseStream([
      'data: {"token":"Hi "}\n\n',
      'data: {"token":"there."}\n\n',
      'data: {"done":true,"provider":"gemini","reply":"Hi there.","action":{"type":"none"}}\n\n',
    ]);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(stream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        }),
      ),
    );

    const result = await askAlterEgo("Tell me about DualWield", { onToken });

    expect(onToken).toHaveBeenNthCalledWith(1, "Hi ");
    expect(onToken).toHaveBeenNthCalledWith(2, "Hi there.");
    expect(result.reply).toBe("Hi there.");
    expect(result.engine).toBe("Gemini Live");
    expect(result.trace?.route).toBe("Gemini Live");
  });
});

describe("Serverless /api/host SSE & JSON handler", () => {
  it("flushes word-group SSE frames and final done payload when stream is true", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      reply: "DualWield runs blind dual-model reviews.",
                      action: { type: "none" },
                    }),
                  },
                ],
              },
            },
          ],
        }),
      }),
    );

    const req = {
      method: "POST",
      headers: {
        "x-forwarded-for": "10.0.0.1",
        accept: "text/event-stream, application/json",
      },
      body: {
        mode: "chat",
        message: "Tell me about DualWield",
        stream: true,
      },
    };
    const res = createMockRes();

    await hostHandler(req, res);

    expect(res.headers["content-type"]).toContain("text/event-stream");
    expect(res.ended).toBe(true);
    expect(res.written.length).toBeGreaterThanOrEqual(2);

    const events = res.written
      .join("")
      .split("\n\n")
      .map((block) => block.trim())
      .filter((block) => block.startsWith("data:"))
      .map((block) => JSON.parse(block.slice(5).trim()));

    const tokenEvents = events.filter((e) => typeof e.token === "string");
    const doneEvent = events.find((e) => e.done === true);

    expect(tokenEvents.length).toBeGreaterThanOrEqual(2);
    expect(tokenEvents.map((e) => e.token).join("")).toBe(
      "DualWield runs blind dual-model reviews.",
    );
    expect(doneEvent).toEqual({
      done: true,
      ok: true,
      provider: "gemini",
      reply: "DualWield runs blind dual-model reviews.",
      action: { type: "none" },
    });
  });

  it("keeps JSON path intact when stream is false", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-gemini-key");
    vi.stubEnv("GROQ_API_KEY", "");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      reply: "DualWield runs blind dual-model reviews.",
                      action: { type: "none" },
                    }),
                  },
                ],
              },
            },
          ],
        }),
      }),
    );

    const req = {
      method: "POST",
      headers: {
        "x-forwarded-for": "10.0.0.2",
        accept: "application/json",
      },
      body: {
        mode: "chat",
        message: "Tell me about DualWield",
        stream: false,
      },
    };
    const res = createMockRes();

    await hostHandler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.jsonPayload).toEqual({
      ok: true,
      provider: "gemini",
      reply: "DualWield runs blind dual-model reviews.",
      action: { type: "none" },
    });
  });
});
