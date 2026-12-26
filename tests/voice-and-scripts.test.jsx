import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, vi, afterEach } from "vitest";
import { VisemeController } from "../src/ai/visemeDriver.js";
import { speakWithVisemes } from "../src/ai/voiceEngine.js";
import { CHECKPOINTS } from "../src/ai/checkpoints.js";
import AlterEgoApp from "../src/components/alterego/AlterEgoApp.jsx";
import VoiceStudioModal, {
  VOICE_SCRIPT_IDS,
} from "../src/components/alterego/VoiceStudioModal.jsx";

globalThis.React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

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

afterEach(() => {
  while (activeRoots.length > 0) {
    const { root, container } = activeRoots.pop();
    act(() => {
      root.unmount();
    });
    container.remove();
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Human voice engine & viseme amplitude driver", () => {
  it("never calls robotic window.speechSynthesis.speak even if muted=false and allowBrowserTts=true", () => {
    const speakMock = vi.fn();
    const cancelMock = vi.fn();
    vi.stubGlobal("speechSynthesis", { speak: speakMock, cancel: cancelMock });
    vi.stubGlobal("SpeechSynthesisUtterance", function MockUtt(text) {
      this.text = text;
    });

    const controller = new VisemeController();
    const stop = speakWithVisemes({
      text: "Hey, I'm Rahman.",
      clipId: "hero",
      visemeController: controller,
      muted: false,
      allowBrowserTts: true,
    });

    expect(speakMock).not.toHaveBeenCalled();
    stop?.();
  });

  it("defaults AlterEgoApp to silent mode (muted=true, Unmute voice button)", () => {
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
    const { container } = mountElement(
      <AlterEgoApp onSwitchToClassic={vi.fn()} />,
    );
    const muteBtn = container.querySelector('button[aria-label="Unmute voice"]');
    expect(muteBtn).not.toBeNull();
  });

  it("drives jawOpen and energy from external audio RMS amplitude and resets on stop", () => {
    const controller = new VisemeController();
    controller.start("Hey, I'm Rahman.");
    controller.setExternalAmplitude(0.85);

    let activeSample;
    for (let i = 0; i < 6; i += 1) {
      activeSample = controller.sample(performance.now() + i * 16);
    }
    expect(activeSample.jawOpen).toBeGreaterThan(0.5);
    expect(activeSample.energy).toBeGreaterThan(0.5);

    controller.stop();
    let idleSample;
    for (let i = 0; i < 25; i += 1) {
      idleSample = controller.sample(performance.now() + 200 + i * 16);
    }
    expect(idleSample.jawOpen).toBeLessThan(0.05);
  });
});

describe("Concise human checkpoint scripts", () => {
  it("keeps every checkpoint narration to at most 2 sentences without December 2026 or confidential leaks", () => {
    const leakRe = /\blovo\b|lovotails|0f086010|sky song|railway/i;
    for (const cp of CHECKPOINTS.values()) {
      expect(cp.narration).not.toMatch(/December 2026/i);
      expect(cp.narration).not.toMatch(leakRe);
      const sentences = cp.narration
        .trim()
        .split(/(?<=[.!?])\s+/)
        .filter(Boolean);
      expect(sentences.length).toBeLessThanOrEqual(2);
    }
  });
});

describe("VoiceStudioModal", () => {
  it("opens, renders voice script rows, and closes on Escape", async () => {
    const onClose = vi.fn();
    const controller = new VisemeController();
    await act(async () => {
      mountElement(
        <VoiceStudioModal
          open={true}
          onClose={onClose}
          visemeController={controller}
        />,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    const dialog = document.querySelector('[role="dialog"].ae-voice-dialog');
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("Record Your Voice Intros");
    for (const id of VOICE_SCRIPT_IDS.slice(0, 4)) {
      expect(dialog.textContent).toContain(id);
    }

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
