import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, vi, afterEach } from "vitest";
import {
  BASE_STAGE_SIZE,
  ZONE_BUST_POSES,
  ZONE_CAMERA_PAN,
  getZoneBustPose,
  getZoneCameraPan,
  getZoneStageLayout,
} from "../src/components/alterego/worldStageConfig.js";
import AlterEgoApp from "../src/components/alterego/AlterEgoApp.jsx";

globalThis.React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const activeRoots = [];

function mountApp() {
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
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(<AlterEgoApp onSwitchToClassic={vi.fn()} />);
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

describe("worldStageConfig spatial choreography", () => {
  const ZONES = ["hero", "projects", "spotlight", "experience", "skills", "resume", "contact"];

  it("defines camera pan and bust pose configs for every zone", () => {
    for (const zone of ZONES) {
      expect(ZONE_CAMERA_PAN[zone]).toBeDefined();
      expect(ZONE_BUST_POSES[zone]).toBeDefined();
      expect(getZoneCameraPan(zone)).toEqual(ZONE_CAMERA_PAN[zone]);
      expect(getZoneBustPose(zone)).toEqual(ZONE_BUST_POSES[zone]);
    }
    expect(getZoneCameraPan("unknown")).toEqual(ZONE_CAMERA_PAN.hero);
    expect(getZoneBustPose("unknown")).toEqual(ZONE_BUST_POSES.hero);
  });

  it("places hero centered and docked perches strictly inside left clearance corridor on 1440×900 and 1280×800", () => {
    const half = BASE_STAGE_SIZE / 2;

    for (const [vw, vh] of [
      [1440, 900],
      [1280, 800],
    ]) {
      const hero = getZoneStageLayout("hero", vw, vh);
      expect(hero.cx).toBeGreaterThan(385);
      expect(hero.cx).toBeLessThan(vw - 372);
      expect(hero.scale).toBeGreaterThanOrEqual(0.72);
      expect(hero.scale).toBeLessThanOrEqual(1.02);

      const seenCenters = new Set();
      for (const zone of ["projects", "experience", "skills", "resume", "contact"]) {
        const layout = getZoneStageLayout(zone, vw, vh);
        const rightEdge = layout.cx + half * layout.scale;
        expect(rightEdge, `${zone} right edge at ${vw}x${vh}`).toBeLessThanOrEqual(
          zone === "contact" ? 325 : 286,
        );
        expect(layout.calloutAnchor).toBeDefined();
        seenCenters.add(`${layout.cx},${layout.cy}`);
      }
      // Every primary docked zone should feel visibly distinct in flight
      expect(seenCenters.size).toBeGreaterThanOrEqual(4);
    }
  });
});

describe("AlterEgoApp 100dvh hero lock & animated Guided Tour CTA", () => {
  it("locks Overview with ae-root--hero and pulses Guided Tour CTA until started", async () => {
    const { container } = mountApp();
    expect(container.querySelector(".ae-root--hero")).not.toBeNull();

    const tourBtn = Array.from(container.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("60s Guided Tour"),
    );
    expect(tourBtn).not.toBeUndefined();
    expect(tourBtn.classList.contains("ae-tour-cta--pulse")).toBe(true);

    await act(async () => {
      tourBtn.click();
      await Promise.resolve();
    });

    // Tour moved out of hero immediately
    expect(container.querySelector(".ae-root--hero")).toBeNull();

    // Return to Overview — pulse should stay retired for the session
    const overviewBtn = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "Overview",
    );
    await act(async () => {
      overviewBtn.click();
      await Promise.resolve();
    });

    const returnedTourBtn = Array.from(container.querySelectorAll("button")).find((btn) =>
      btn.textContent?.includes("60s Guided Tour"),
    );
    expect(returnedTourBtn).not.toBeUndefined();
    expect(returnedTourBtn.classList.contains("ae-tour-cta--pulse")).toBe(false);
  });
});
