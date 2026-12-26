import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, vi, afterEach } from "vitest";
import BrainInspectorDrawer from "../src/components/alterego/BrainInspectorDrawer.jsx";
import IPhoneChatWindow from "../src/components/alterego/IPhoneChatWindow.jsx";
import AlterEgoApp from "../src/components/alterego/AlterEgoApp.jsx";

globalThis.React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const MOCK_TRACE = {
  route: "Local BM25",
  latencyMs: 4,
  activeCheckpoint: {
    id: "proj-dualwield",
    kind: "project",
    title: "DualWield",
  },
  retrievedDocs: [
    {
      id: "proj-dualwield",
      kind: "project",
      title: "DualWield",
      score: 5.42,
      preview:
        "Blind multi-model code review CLI comparing Claude and Gemini with hostile-input sandboxing.",
    },
    {
      id: "proj-l-grip",
      kind: "project",
      title: "L-GRIP",
      score: 2.71,
      preview:
        "Fuses three small LoRA models into a fast log anomaly filter outperforming a 70B baseline.",
    },
  ],
  toolCall: {
    name: "show_project",
    label: "DualWield",
  },
};

const activeRoots = [];

function mountElement(element) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(element);
  });
  activeRoots.push({ root, container });
  return { container, root };
}

function stubMatchMedia() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

function createControllableSseStream() {
  const encoder = new TextEncoder();
  let controller;
  const body = new ReadableStream({
    start(ctrl) {
      controller = ctrl;
    },
  });
  return {
    body,
    push(chunk) {
      controller.enqueue(encoder.encode(chunk));
    },
    close() {
      controller.close();
    },
  };
}

function submitChatMessage(container, text) {
  const input = container.querySelector('input[aria-label="Message Rahman"]');
  const form = container.querySelector("form.ae-iphone-inputbar");
  expect(input).not.toBeNull();
  expect(form).not.toBeNull();

  const setInputValue = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  ).set;

  act(() => {
    setInputValue.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

  act(() => {
    form.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });
}

afterEach(() => {
  while (activeRoots.length > 0) {
    const { root, container } = activeRoots.pop();
    act(() => {
      root.unmount();
    });
    container.remove();
  }
  vi.useRealTimers();
  delete window.__ENABLE_HOST_API__;
  vi.unstubAllGlobals();
});

describe("BrainInspectorDrawer", () => {
  it("renders nothing when open is false", () => {
    const { container } = mountElement(
      <BrainInspectorDrawer open={false} trace={MOCK_TRACE} onClose={vi.fn()} />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("displays trace telemetry, normalized BM25 score bars, and invokes onClose when closed", () => {
    const onClose = vi.fn();
    const { container } = mountElement(
      <BrainInspectorDrawer open={true} trace={MOCK_TRACE} onClose={onClose} />,
    );

    expect(container.textContent).toContain("Local BM25");
    expect(container.textContent).toContain("4ms");
    expect(container.textContent).toContain("DualWield");
    expect(container.textContent).toContain("5.42");
    expect(container.textContent).toContain("show_project");

    const bars = container.querySelectorAll('[role="progressbar"]');
    expect(bars.length).toBe(2);
    const fill0 = bars[0].querySelector(".ae-brain-score-fill");
    const fill1 = bars[1].querySelector(".ae-brain-score-fill");
    expect(fill0?.style.width).toBe("100%");
    expect(fill1?.style.width).toBe("50%");

    const closeBtn = container.querySelector('button[aria-label*="Close" i]');
    expect(closeBtn).not.toBeNull();
    act(() => {
      closeBtn.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders clean awaiting-turn state when opened before the first turn (null trace)", () => {
    const onClose = vi.fn();
    const { container } = mountElement(
      <BrainInspectorDrawer open={true} trace={null} onClose={onClose} />,
    );

    expect(container.innerHTML).not.toBe("");
    expect(container.textContent).toMatch(/awaiting|no turn/i);

    const closeBtn = container.querySelector('button[aria-label*="Close" i]');
    expect(closeBtn).not.toBeNull();
    act(() => {
      closeBtn.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders empty retrievedDocs state and non-finite latency fallback cleanly", () => {
    const { container } = mountElement(
      <BrainInspectorDrawer
        open={true}
        trace={{
          route: "Local BM25",
          latencyMs: Number.NaN,
          activeCheckpoint: null,
          retrievedDocs: [],
          toolCall: null,
        }}
        onClose={vi.fn()}
      />,
    );

    expect(container.textContent).toContain("Retrieved Context (0)");
    expect(container.textContent).toContain(
      "No matching corpus snippets retrieved for this turn.",
    );
    expect(container.textContent).toContain("Overview / Freeform query");
    expect(container.textContent).toContain("Direct reply (no UI tool dispatched)");
    expect(container.textContent).toContain("—");
    expect(container.querySelectorAll('[role="progressbar"]').length).toBe(0);
  });
});

describe("IPhoneChatWindow Brain toggle button", () => {
  it("renders FiCpu Inspect AI brain button and calls onToggleBrain on click", () => {
    const onToggleBrain = vi.fn();
    const { container } = mountElement(
      <IPhoneChatWindow
        messages={[]}
        aiState="idle"
        muted={false}
        onToggleMute={vi.fn()}
        isListening={false}
        sttSupported={false}
        handsFree={false}
        onToggleHandsFree={vi.fn()}
        interimTranscript=""
        onToggleMic={vi.fn()}
        onSendMessage={vi.fn()}
        quickPrompts={["DualWield"]}
        collapsed={false}
        onToggleCollapse={vi.fn()}
        onToggleSettings={vi.fn()}
        brainOpen={true}
        onToggleBrain={onToggleBrain}
      />,
    );

    const brainBtn = container.querySelector(
      '.ae-iphone-top button[aria-label="Inspect AI brain"]',
    );
    expect(brainBtn).not.toBeNull();
    expect(brainBtn.getAttribute("title")).toBe("Inspect RAG & tool-call trace");
    expect(brainBtn.getAttribute("aria-pressed")).toBe("true");

    act(() => {
      brainBtn.click();
    });
    expect(onToggleBrain).toHaveBeenCalledTimes(1);
  });
});

describe("AlterEgoApp Brain drawer, Esc guard, checkpoint trace, and SSE turn guards", () => {
  it("toggles BrainInspectorDrawer from iPhone header and closes it on Escape", () => {
    stubMatchMedia();
    const { container } = mountElement(
      <AlterEgoApp onSwitchToClassic={vi.fn()} />,
    );

    expect(container.querySelector(".ae-brain-drawer")).toBeNull();

    const brainBtn = container.querySelector(
      'button[aria-label="Inspect AI brain"]',
    );
    expect(brainBtn).not.toBeNull();

    act(() => {
      brainBtn.click();
    });

    const drawer = container.querySelector(".ae-brain-drawer");
    expect(drawer).not.toBeNull();
    expect(drawer.textContent).toMatch(/awaiting|no turn/i);

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });

    expect(container.querySelector(".ae-brain-drawer")).toBeNull();
  });

  it("keeps BrainInspectorDrawer open when Escape closes CaseStudy first, then closes drawer on next Escape", async () => {
    stubMatchMedia();
    const { container } = mountElement(
      <AlterEgoApp onSwitchToClassic={vi.fn()} />,
    );

    const brainBtn = container.querySelector(
      'button[aria-label="Inspect AI brain"]',
    );
    act(() => {
      brainBtn.click();
    });
    expect(container.querySelector(".ae-brain-drawer")).not.toBeNull();

    submitChatMessage(container, "Open DualWield case study");

    await act(async () => {
      await new Promise((r) => setTimeout(r, 80));
    });

    // CaseStudy modal mounts lazily with Close button aria-label="Close"
    expect(container.querySelector('button[aria-label="Close"]')).not.toBeNull();
    expect(container.querySelector(".ae-brain-drawer")).not.toBeNull();

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(container.querySelector('button[aria-label="Close"]')).toBeNull();
    expect(container.querySelector(".ae-brain-drawer")).not.toBeNull();

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(container.querySelector(".ae-brain-drawer")).toBeNull();
  });

  it("updates latestTrace in BrainInspectorDrawer on narrateCheckpoint viewport dwell", async () => {
    stubMatchMedia();
    vi.useFakeTimers();

    let observerCallback = null;
    const observed = new Set();
    vi.stubGlobal(
      "IntersectionObserver",
      vi.fn().mockImplementation(function MockIntersectionObserver(cb) {
        observerCallback = cb;
        return {
          observe: (el) => observed.add(el),
          unobserve: (el) => observed.delete(el),
          disconnect: () => observed.clear(),
        };
      }),
    );

    const { container } = mountElement(
      <AlterEgoApp onSwitchToClassic={vi.fn()} />,
    );

    const workNavBtn = [...container.querySelectorAll(".ae-nav-btn")].find(
      (btn) => btn.textContent?.trim() === "Work",
    );
    expect(workNavBtn).toBeDefined();

    act(() => {
      workNavBtn.click();
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });

    const dualWieldCard = container.querySelector(
      '[data-checkpoint="proj-dualwield"]',
    );
    expect(dualWieldCard).not.toBeNull();
    expect(observed.has(dualWieldCard)).toBe(true);

    act(() => {
      observerCallback([
        {
          target: dualWieldCard,
          isIntersecting: true,
          intersectionRatio: 0.9,
        },
      ]);
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
      await Promise.resolve();
    });

    const brainBtn = container.querySelector(
      'button[aria-label="Inspect AI brain"]',
    );
    act(() => {
      brainBtn.click();
    });

    const drawer = container.querySelector(".ae-brain-drawer");
    expect(drawer).not.toBeNull();
    expect(drawer.textContent).toContain("Local BM25");
    expect(drawer.textContent).toContain("DualWield");
    expect(drawer.textContent).toContain("checkpoint");
  });

  it("streams partial tokens to callout and overwrites with authoritative fallback reply plus trace", async () => {
    stubMatchMedia();
    window.__ENABLE_HOST_API__ = true;

    const sse = createControllableSseStream();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ "content-type": "text/event-stream" }),
        body: sse.body,
      }),
    );

    const { container } = mountElement(
      <AlterEgoApp onSwitchToClassic={vi.fn()} />,
    );

    submitChatMessage(container, "Tell me about DualWield");

    await act(async () => {
      await Promise.resolve();
      sse.push('data: {"token":"Streaming partial "}\n\n');
      await new Promise((r) => setTimeout(r, 20));
    });

    const streamingCallout = container.querySelector(".ae-callout-text");
    expect(streamingCallout?.textContent).toBe("Streaming partial ");

    await act(async () => {
      // Close stream without { done: true } to force fallback to local authoritative reply
      sse.close();
      await new Promise((r) => setTimeout(r, 40));
    });

    const finalCallout = container.querySelector(".ae-callout-text");
    expect(finalCallout?.textContent).toContain("DualWield");
    expect(finalCallout?.textContent).not.toBe("Streaming partial ");

    const brainBtn = container.querySelector(
      'button[aria-label="Inspect AI brain"]',
    );
    act(() => {
      brainBtn.click();
    });

    const drawer = container.querySelector(".ae-brain-drawer");
    expect(drawer).not.toBeNull();
    expect(drawer.textContent).toContain("Local BM25");
    expect(drawer.textContent).toContain("DualWield");
  });

  it("ignores stale onToken updates and superseded turn completions during concurrent SSE turns", async () => {
    stubMatchMedia();
    window.__ENABLE_HOST_API__ = true;

    const sse1 = createControllableSseStream();
    const sse2 = createControllableSseStream();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "text/event-stream" }),
        body: sse1.body,
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ "content-type": "text/event-stream" }),
        body: sse2.body,
      });
    vi.stubGlobal("fetch", fetchMock);

    const { container } = mountElement(
      <AlterEgoApp onSwitchToClassic={vi.fn()} />,
    );

    submitChatMessage(container, "Tell me about DualWield");

    await act(async () => {
      await Promise.resolve();
      sse1.push('data: {"token":"Stale turn 1 "}\n\n');
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(container.querySelector(".ae-callout-text")?.textContent).toBe(
      "Stale turn 1 ",
    );

    // Supersede turn 1 while sse1 is still streaming
    submitChatMessage(container, "Tell me about ImmersEstate");

    await act(async () => {
      await Promise.resolve();
      sse1.push('data: {"token":"Late stale token "}\n\n');
      sse1.close();
      await new Promise((r) => setTimeout(r, 40));
    });

    // Late turn 1 tokens and fallback completion must not overwrite turn 2 state
    const calloutAfterStale = container.querySelector(".ae-callout-text");
    expect(calloutAfterStale?.textContent || "").not.toContain(
      "Late stale token",
    );
    expect(calloutAfterStale?.textContent || "").not.toContain("DualWield");

    await act(async () => {
      sse2.push('data: {"token":"ImmersEstate live "}\n\n');
      sse2.push(
        'data: {"done":true,"ok":true,"provider":"gemini","reply":"ImmersEstate live final reply.","action":{"type":"none"}}\n\n',
      );
      sse2.close();
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(container.querySelector(".ae-callout-text")?.textContent).toBe(
      "ImmersEstate live final reply.",
    );

    const brainBtn = container.querySelector(
      'button[aria-label="Inspect AI brain"]',
    );
    act(() => {
      brainBtn.click();
    });

    const drawer = container.querySelector(".ae-brain-drawer");
    expect(drawer).not.toBeNull();
    expect(drawer.textContent).toContain("Gemini Live");
    expect(drawer.textContent).toContain("ImmersEstate");
    expect(drawer.textContent).not.toContain("DualWield");
  });

  it("does not cancel an in-flight SSE chat turn or strand thinking state when toggling Live Guide", async () => {
    stubMatchMedia();
    window.__ENABLE_HOST_API__ = true;

    const sse = createControllableSseStream();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ "content-type": "text/event-stream" }),
        body: sse.body,
      }),
    );

    const { container } = mountElement(
      <AlterEgoApp onSwitchToClassic={vi.fn()} />,
    );

    submitChatMessage(container, "Tell me about DualWield");
    expect(container.querySelector(".ae-island-label")?.textContent).toBe(
      "Thinking",
    );
    expect(container.querySelector(".ae-typing")).not.toBeNull();

    await act(async () => {
      await Promise.resolve();
      sse.push('data: {"token":"DualWield streams "}\n\n');
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(container.querySelector(".ae-callout-text")?.textContent).toBe(
      "DualWield streams ",
    );
    expect(container.querySelector(".ae-island-label")?.textContent).toBe(
      "Thinking",
    );

    // Toggle Live Guide off mid-turn while aiState is still "thinking"
    const guideBtn = container.querySelector("button.ae-guide-pill");
    expect(guideBtn).not.toBeNull();
    expect(guideBtn.className).toContain("ae-guide-pill--on");
    act(() => {
      guideBtn.click();
    });
    expect(guideBtn.className).not.toContain("ae-guide-pill--on");

    // Resolve the SSE stream and confirm reply, trace, and aiState complete cleanly
    await act(async () => {
      sse.push(
        'data: {"done":true,"ok":true,"provider":"gemini","reply":"DualWield compares Claude and Gemini in parallel.","action":{"type":"none"}}\n\n',
      );
      sse.close();
      await new Promise((r) => setTimeout(r, 40));
    });

    expect(container.querySelector(".ae-callout-text")?.textContent).toBe(
      "DualWield compares Claude and Gemini in parallel.",
    );
    expect(container.querySelector(".ae-typing")).toBeNull();
    expect(container.querySelector(".ae-island-label")?.textContent).not.toBe(
      "Thinking",
    );
    expect(container.querySelector(".ae-iphone-messages")?.textContent).toContain(
      "DualWield compares Claude and Gemini in parallel.",
    );

    const brainBtn = container.querySelector(
      'button[aria-label="Inspect AI brain"]',
    );
    act(() => {
      brainBtn.click();
    });

    const drawer = container.querySelector(".ae-brain-drawer");
    expect(drawer).not.toBeNull();
    expect(drawer.textContent).toContain("Gemini Live");
    expect(drawer.textContent).toContain("DualWield");
  });
});
