import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, vi, afterEach } from "vitest";
import AlterEgoApp, {
  shouldDefaultCollapseChat,
} from "../src/components/alterego/AlterEgoApp.jsx";

globalThis.React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const activeRoots = [];
const originalInnerWidthDescriptor = Object.getOwnPropertyDescriptor(
  window,
  "innerWidth",
);
const originalInnerHeightDescriptor = Object.getOwnPropertyDescriptor(
  window,
  "innerHeight",
);

function setViewport(width, height = 844) {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: width,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    writable: true,
    value: height,
  });
}

function restoreViewport() {
  if (originalInnerWidthDescriptor) {
    Object.defineProperty(window, "innerWidth", originalInnerWidthDescriptor);
  }
  if (originalInnerHeightDescriptor) {
    Object.defineProperty(window, "innerHeight", originalInnerHeightDescriptor);
  }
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
  restoreViewport();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("shouldDefaultCollapseChat", () => {
  it("collapses chat on viewports narrower than 1024px and keeps it expanded on desktop", () => {
    expect(shouldDefaultCollapseChat(390)).toBe(true);
    expect(shouldDefaultCollapseChat(1023)).toBe(true);
    expect(shouldDefaultCollapseChat(1024)).toBe(false);
    expect(shouldDefaultCollapseChat(1440)).toBe(false);

    setViewport(390, 844);
    expect(shouldDefaultCollapseChat()).toBe(true);

    setViewport(1440, 900);
    expect(shouldDefaultCollapseChat()).toBe(false);
  });
});

describe("AlterEgoApp mobile layout & navigation drawer (390×844)", () => {
  it("defaults chat sheet to collapsed Ask Rahman pill on 390px viewport and toggles cleanly", () => {
    stubMatchMedia();
    setViewport(390, 844);

    const { container } = mountElement(
      <AlterEgoApp onSwitchToClassic={vi.fn()} />,
    );

    const pill = container.querySelector(".ae-iphone-pill");
    expect(pill).not.toBeNull();
    expect(pill.textContent).toContain("Ask Rahman");
    expect(container.querySelector(".ae-iphone-bezel")).toBeNull();

    // Expanding pill opens the conversation sheet
    act(() => {
      pill.click();
    });
    expect(container.querySelector(".ae-iphone-bezel")).not.toBeNull();
    expect(container.querySelector(".ae-iphone-pill")).toBeNull();
  });

  it("opens mobile drawer with all 6 sections, lighting cycle, Live Guide, Inspect Brain, and Classic, and closes on section click or Escape", () => {
    stubMatchMedia();
    setViewport(390, 844);
    const onSwitchToClassic = vi.fn();

    const { container } = mountElement(
      <AlterEgoApp onSwitchToClassic={onSwitchToClassic} />,
    );

    expect(container.querySelector(".ae-mobile-drawer")).toBeNull();
    const menuBtn = container.querySelector('button[aria-label="Open menu"]');
    expect(menuBtn).not.toBeNull();
    expect(menuBtn.className).toContain("ae-mobile-menu-btn");

    act(() => {
      menuBtn.click();
    });

    const drawer = container.querySelector(".ae-mobile-drawer");
    expect(drawer).not.toBeNull();

    const expectedSections = [
      "Overview",
      "Work",
      "Experience",
      "Resume",
      "Skills",
      "Contact",
    ];
    for (const label of expectedSections) {
      const btn = [...drawer.querySelectorAll("button")].find((b) =>
        b.textContent?.includes(label),
      );
      expect(btn).toBeDefined();
    }

    // Lighting mode cycle stays in drawer and cycles labels
    const lightBtn = [...drawer.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Light"),
    );
    expect(lightBtn).toBeDefined();
    expect(lightBtn.textContent).toContain("Auto");
    act(() => {
      lightBtn.click();
    });
    expect(container.querySelector(".ae-mobile-drawer")).not.toBeNull();
    expect(lightBtn.textContent).toContain("Dawn");
    act(() => {
      lightBtn.click();
    });
    expect(lightBtn.textContent).toContain("Day");

    // Live Guide toggle stays in drawer and updates state
    const guideBtn = [...drawer.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Guide"),
    );
    expect(guideBtn).toBeDefined();
    expect(guideBtn.getAttribute("aria-pressed")).toBe("true");
    act(() => {
      guideBtn.click();
    });
    expect(container.querySelector(".ae-mobile-drawer")).not.toBeNull();
    expect(guideBtn.getAttribute("aria-pressed")).toBe("false");

    // Clicking a section navigates and closes the drawer
    const workBtn = [...drawer.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Work"),
    );
    act(() => {
      workBtn.click();
    });
    expect(container.querySelector(".ae-mobile-drawer")).toBeNull();
    expect(
      container.querySelector('[data-checkpoint="section-projects"]'),
    ).not.toBeNull();

    // Re-open drawer and test Inspect Brain auto-closes drawer
    const reopenBtn = container.querySelector('button[aria-label="Open menu"]');
    act(() => {
      reopenBtn.click();
    });
    const brainDrawerBtn = [
      ...container.querySelectorAll(".ae-mobile-drawer button"),
    ].find((b) => b.textContent?.includes("Inspect Brain"));
    expect(brainDrawerBtn).toBeDefined();
    act(() => {
      brainDrawerBtn.click();
    });
    expect(container.querySelector(".ae-mobile-drawer")).toBeNull();
    expect(container.querySelector(".ae-brain-drawer")).not.toBeNull();

    // Close Brain drawer on Escape, re-open mobile drawer, and close mobile drawer on Escape
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(container.querySelector(".ae-brain-drawer")).toBeNull();

    act(() => {
      container.querySelector('button[aria-label="Open menu"]').click();
    });
    expect(container.querySelector(".ae-mobile-drawer")).not.toBeNull();

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(container.querySelector(".ae-mobile-drawer")).toBeNull();

    // Backdrop click also closes mobile drawer
    act(() => {
      container.querySelector('button[aria-label="Open menu"]').click();
    });
    const backdrop = container.querySelector(".ae-mobile-backdrop");
    expect(backdrop).not.toBeNull();
    act(() => {
      backdrop.click();
    });
    expect(container.querySelector(".ae-mobile-drawer")).toBeNull();

    // Re-open mobile drawer and trigger Classic button
    act(() => {
      container.querySelector('button[aria-label="Open menu"]').click();
    });
    const classicBtn = [
      ...container.querySelectorAll(".ae-mobile-drawer button"),
    ].find((b) => b.textContent?.includes("Classic"));
    expect(classicBtn).toBeDefined();
    act(() => {
      classicBtn.click();
    });
    expect(container.querySelector(".ae-mobile-drawer")).toBeNull();
    expect(onSwitchToClassic).toHaveBeenCalledTimes(1);
  });

  it("closes mobile drawer on Cmd+K / settings / tour and enforces Escape precedence below settingsOpen", async () => {
    stubMatchMedia();
    setViewport(390, 844);

    const { container } = mountElement(
      <AlterEgoApp onSwitchToClassic={vi.fn()} />,
    );

    // 1. Cmd+K auto-closes open mobile drawer
    act(() => {
      container.querySelector('button[aria-label="Open menu"]').click();
    });
    expect(container.querySelector(".ae-mobile-drawer")).not.toBeNull();

    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
      );
    });
    expect(container.querySelector(".ae-mobile-drawer")).toBeNull();
    expect(container.querySelector(".ae-cmd-dialog")).not.toBeNull();

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(container.querySelector(".ae-cmd-dialog")).toBeNull();

    // 2. Starting Guided Tour auto-closes mobile drawer
    act(() => {
      container.querySelector('button[aria-label="Open menu"]').click();
    });
    expect(container.querySelector(".ae-mobile-drawer")).not.toBeNull();
    const tourBtn = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("60s Guided Tour"),
    );
    expect(tourBtn).toBeDefined();
    act(() => {
      tourBtn.click();
    });
    expect(container.querySelector(".ae-mobile-drawer")).toBeNull();

    // Stop tour so audio/timers clean up
    const stopBtn = container.querySelector('button[aria-label="Stop tour"]');
    if (stopBtn) {
      act(() => {
        stopBtn.click();
      });
    }

    // 3. Toggling Settings from expanded chat closes mobile drawer, and Escape closes Settings before mobileMenuOpen
    act(() => {
      container.querySelector(".ae-iphone-pill").click();
    });
    act(() => {
      container.querySelector('button[aria-label="Open menu"]').click();
    });
    expect(container.querySelector(".ae-mobile-drawer")).not.toBeNull();

    act(() => {
      container.querySelector('button[aria-label="Model settings"]').click();
    });
    expect(container.querySelector(".ae-settings-popover")).not.toBeNull();
    expect(container.querySelector(".ae-mobile-drawer")).toBeNull();

    // Re-open mobile drawer while Settings is open: Escape closes Settings first, then mobile drawer
    act(() => {
      container.querySelector('button[aria-label="Open menu"]').click();
    });
    expect(container.querySelector(".ae-settings-popover")).not.toBeNull();
    expect(container.querySelector(".ae-mobile-drawer")).not.toBeNull();

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(container.querySelector(".ae-settings-popover")).toBeNull();
    expect(container.querySelector(".ae-mobile-drawer")).not.toBeNull();

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(container.querySelector(".ae-mobile-drawer")).toBeNull();

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });
  });
});
