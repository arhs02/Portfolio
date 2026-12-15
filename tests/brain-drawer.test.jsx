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

afterEach(() => {
  while (activeRoots.length > 0) {
    const { root, container } = activeRoots.pop();
    act(() => {
      root.unmount();
    });
    container.remove();
  }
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

describe("AlterEgoApp Brain drawer, Esc handling, and SSE streaming fallback", () => {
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

  it("streams partial tokens to callout and overwrites with authoritative fallback reply plus trace", async () => {
    stubMatchMedia();
    window.__ENABLE_HOST_API__ = true;

    let streamController;
    const encoder = new TextEncoder();
    const sseBody = new ReadableStream({
      start(controller) {
        streamController = controller;
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ "content-type": "text/event-stream" }),
        body: sseBody,
      }),
    );

    const { container } = mountElement(
      <AlterEgoApp onSwitchToClassic={vi.fn()} />,
    );

    const input = container.querySelector('input[aria-label="Message Rahman"]');
    const form = container.querySelector("form.ae-iphone-inputbar");
    expect(input).not.toBeNull();
    expect(form).not.toBeNull();

    const setInputValue = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value",
    ).set;

    act(() => {
      setInputValue.call(input, "Tell me about DualWield");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

    act(() => {
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });

    await act(async () => {
      await Promise.resolve();
      streamController.enqueue(
        encoder.encode('data: {"token":"Streaming partial "}\n\n'),
      );
      await new Promise((r) => setTimeout(r, 20));
    });

    const streamingCallout = container.querySelector(".ae-callout-text");
    expect(streamingCallout?.textContent).toBe("Streaming partial ");

    await act(async () => {
      // Close stream without { done: true } to force fallback to local authoritative reply
      streamController.close();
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
});
