import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import ModeGate, { resolveInitialMode } from "../src/components/ModeGate.jsx";
import App from "../src/App.jsx";

globalThis.React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const activeRoots = [];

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

function mount(element) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(element);
  });
  activeRoots.push({ root, container });
  return { container, root };
}

beforeEach(() => {
  sessionStorage.clear();
  window.history.replaceState({}, "", "/Portfolio/");
  stubMatchMedia();
});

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

describe("resolveInitialMode", () => {
  it("defaults to gate and honors URL shortcuts and session persistence", () => {
    expect(resolveInitialMode("", null)).toBe("gate");
    expect(resolveInitialMode("?mode=ai", null)).toBe("ai");
    expect(resolveInitialMode("?mode=plain", null)).toBe("plain");
    expect(resolveInitialMode("?mode=classic", null)).toBe("plain");
    expect(resolveInitialMode("?mode=gate", "ai")).toBe("gate");
    expect(resolveInitialMode("?bust=/models/test.glb", "plain")).toBe("ai");
    expect(resolveInitialMode("?record=1", "plain")).toBe("ai");
    expect(resolveInitialMode("", "plain")).toBe("plain");
    expect(resolveInitialMode("", "ai")).toBe("ai");
    expect(resolveInitialMode("", "unknown")).toBe("gate");
  });
});

describe("ModeGate", () => {
  it("renders both halves, triggers callbacks, and prefetches GLB only once on left hover", () => {
    const fetchSpy = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchSpy);
    const onChooseAi = vi.fn();
    const onChoosePlain = vi.fn();

    const { container } = mount(
      <ModeGate onChooseAi={onChooseAi} onChoosePlain={onChoosePlain} />,
    );

    const buttons = Array.from(container.querySelectorAll("button"));
    const aiBtn = buttons.find((b) => b.textContent?.includes("Built With AI"));
    const plainBtn = buttons.find((b) => b.textContent?.includes("Open plain site"));
    expect(aiBtn).toBeDefined();
    expect(plainBtn).toBeDefined();
    expect(plainBtn.textContent).toContain("Abdul Rahman Hussain Siddique");
    expect(plainBtn.textContent.toLowerCase()).not.toContain("gimmicks");
    expect(plainBtn.textContent.toLowerCase()).not.toContain("spectacle");
    expect(plainBtn.textContent).not.toContain("Plain Version");

    // Hovering / focusing left triggers single GLB warmup
    act(() => {
      aiBtn.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      aiBtn.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      aiBtn.focus();
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toContain("rahman-dbz-hero.glb");

    act(() => {
      aiBtn.click();
      plainBtn.click();
    });
    expect(onChooseAi).toHaveBeenCalledTimes(1);
    expect(onChoosePlain).toHaveBeenCalledTimes(1);
  });
});

describe("App split gate & authentic plain HTML mode integration", () => {
  it("opens ModeGate on fresh visit and transitions into pure-white plain HTML mode with zero canvas, veil, or display classes", () => {
    const { container } = mount(<App />);
    expect(container.querySelector(".mg-root")).not.toBeNull();

    const plainBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Open plain site"),
    );
    act(() => {
      plainBtn.click();
    });

    expect(container.querySelector(".mg-root")).toBeNull();
    const plainSite = container.querySelector(".plain-site");
    expect(plainSite).not.toBeNull();
    expect(plainSite.querySelectorAll("canvas")).toHaveLength(0);
    expect(plainSite.querySelectorAll(".veil")).toHaveLength(0);
    expect(plainSite.querySelectorAll(".display")).toHaveLength(0);
    expect(sessionStorage.getItem("portfolio_mode_v1")).toBe("plain");
  });

  it("bypasses gate straight into plain HTML mode on ?mode=plain and allows switching to Split view or 3D AI version", () => {
    window.history.replaceState({}, "", "/Portfolio/?mode=plain");
    const { container } = mount(<App />);
    expect(container.querySelector(".mg-root")).toBeNull();
    expect(container.querySelector(".plain-site")).not.toBeNull();
    expect(container.querySelectorAll("canvas")).toHaveLength(0);
    expect(container.querySelectorAll(".veil")).toHaveLength(0);
    expect(container.querySelectorAll(".display")).toHaveLength(0);

    // Toggle full projects list
    const moreBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Show all"),
    );
    expect(moreBtn).toBeDefined();
    act(() => {
      moreBtn.click();
    });
    expect(moreBtn.textContent).toBe("Show fewer");

    // Return to Split view
    const splitBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.trim() === "Split view",
    );
    act(() => {
      splitBtn.click();
    });
    expect(container.querySelector(".mg-root")).not.toBeNull();
  });
});
