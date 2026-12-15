import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, vi, afterEach } from "vitest";
import JarvisHeadCanvas, {
  resolveBustUrl,
  rimColorsForLightMode,
  applyArkitMorphs,
} from "../src/components/alterego/JarvisHeadCanvas.jsx";

globalThis.React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const activeRoots = [];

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

describe("resolveBustUrl", () => {
  it("returns null when neither search query nor env URL is configured", () => {
    expect(resolveBustUrl("", undefined)).toBeNull();
    expect(resolveBustUrl(undefined, undefined)).toBeNull();
    expect(resolveBustUrl("?view=projects", "")).toBeNull();
    expect(resolveBustUrl("?bust=", "   ")).toBeNull();
  });

  it("accepts safe relative and https bust URLs and rejects unsafe protocols", () => {
    expect(resolveBustUrl("?bust=/models/me.glb", undefined)).toBe(
      "/models/me.glb",
    );
    expect(resolveBustUrl("?bust=https://cdn.example.com/bust.glb", undefined)).toBe(
      "https://cdn.example.com/bust.glb",
    );
    expect(resolveBustUrl("", "/models/env-bust.glb")).toBe(
      "/models/env-bust.glb",
    );
    expect(
      resolveBustUrl("?bust=/models/query.glb", "/models/env-bust.glb"),
    ).toBe("/models/query.glb");

    expect(resolveBustUrl("?bust=javascript:alert(1)", undefined)).toBeNull();
    expect(
      resolveBustUrl("?bust=data:text/html,<script>alert(1)</script>", undefined),
    ).toBeNull();
    expect(resolveBustUrl("?bust=vbscript:msgbox(1)", undefined)).toBeNull();
    expect(resolveBustUrl("?bust=//evil.example/bust.glb", undefined)).toBeNull();
    expect(resolveBustUrl("", "javascript:alert(1)")).toBeNull();
  });
});

describe("rimColorsForLightMode", () => {
  it("returns distinct valid hex palettes for dawn, day, and dusk", () => {
    const dawn = rimColorsForLightMode("dawn");
    const day = rimColorsForLightMode("day");
    const dusk = rimColorsForLightMode("dusk");
    const hexRe = /^#[0-9a-f]{6}$/i;

    for (const palette of [dawn, day, dusk]) {
      expect(palette.rimHex).toMatch(hexRe);
      expect(palette.keyHex).toMatch(hexRe);
      expect(typeof palette.rimIntensity).toBe("number");
      expect(palette.rimIntensity).toBeGreaterThan(0);
    }

    expect(new Set([dawn.rimHex, day.rimHex, dusk.rimHex]).size).toBe(3);
    expect(new Set([dawn.keyHex, day.keyHex, dusk.keyHex]).size).toBe(3);

    const parseRgb = (hex) => ({
      r: parseInt(hex.slice(1, 3), 16),
      g: parseInt(hex.slice(3, 5), 16),
      b: parseInt(hex.slice(5, 7), 16),
    });

    // Dawn peach-rose: warm red dominates
    const dawnRgb = parseRgb(dawn.rimHex);
    expect(dawnRgb.r).toBeGreaterThan(dawnRgb.g);
    expect(dawnRgb.r).toBeGreaterThan(dawnRgb.b);

    // Day cool-silver: cool blue is at least red
    const dayRgb = parseRgb(day.rimHex);
    expect(dayRgb.b).toBeGreaterThanOrEqual(dayRgb.r);

    // Dusk amber-gold: strong warm amber channel balance (R > G > B)
    const duskRgb = parseRgb(dusk.rimHex);
    expect(duskRgb.r).toBeGreaterThan(duskRgb.g);
    expect(duskRgb.g).toBeGreaterThan(duskRgb.b);
  });

  it("handles auto and unknown modes safely without mutating internal defaults", () => {
    const autoPalette = rimColorsForLightMode("auto");
    const unknownPalette = rimColorsForLightMode("midnight");

    expect(autoPalette.rimHex).toMatch(/^#[0-9a-f]{6}$/i);
    expect(autoPalette.keyHex).toMatch(/^#[0-9a-f]{6}$/i);
    expect(unknownPalette).toEqual(autoPalette);

    autoPalette.rimHex = "#000000";
    expect(rimColorsForLightMode("auto").rimHex).not.toBe("#000000");
  });
});

describe("applyArkitMorphs", () => {
  it("writes bounded floats [0..1] for mapped keys without mutating undefined keys", () => {
    const influences = [0, 0, 0, 0];
    const dict = {
      jawOpen: 0,
      eyeBlinkLeft: 1,
      eyeBlinkRight: 2,
      browInnerUp: 3,
    };

    applyArkitMorphs(influences, dict, {
      jawOpen: 0.6,
      blinkWave: 0.9,
      isThinking: true,
      isListening: false,
    });

    expect(influences[0]).toBeCloseTo(0.6, 5);
    expect(influences[1]).toBeCloseTo(0.9, 5);
    expect(influences[2]).toBeCloseTo(0.9, 5);
    expect(influences[3]).toBeGreaterThan(0);
    expect(influences[3]).toBeLessThanOrEqual(1);
    expect(influences).toHaveLength(4);
    expect(Object.prototype.hasOwnProperty.call(influences, "undefined")).toBe(
      false,
    );
  });

  it("clamps out-of-range inputs and adapts brow morphs across states", () => {
    const dict = {
      jawOpen: 0,
      eyeBlinkLeft: 1,
      browInnerUp: 2,
      browDownLeft: 3,
      browDownRight: 4,
    };
    const listening = [0, 0, 0, 0, 0];
    const thinking = [0, 0, 0, 0, 0];
    const idle = [0, 0, 0, 0, 0];

    applyArkitMorphs(listening, dict, {
      jawOpen: 1.8,
      blinkWave: -0.3,
      isListening: true,
      isThinking: false,
    });
    applyArkitMorphs(thinking, dict, {
      jawOpen: 0,
      blinkWave: 0,
      isListening: false,
      isThinking: true,
    });
    applyArkitMorphs(idle, dict, {
      jawOpen: 0,
      blinkWave: 0,
      isListening: false,
      isThinking: false,
    });

    expect(listening[0]).toBe(1);
    expect(listening[1]).toBe(0);
    expect(listening[2]).toBeGreaterThan(idle[2]);
    expect(thinking[3]).toBeGreaterThan(idle[3]);
    expect(thinking[4]).toBeGreaterThan(idle[4]);

    // Safe no-op on null/missing inputs
    expect(() => applyArkitMorphs(null, dict, {})).not.toThrow();
    expect(() => applyArkitMorphs(idle, null, {})).not.toThrow();
  });
});

describe("JarvisHeadCanvas network probe guard", () => {
  it("never calls fetch when no bustUrl is configured", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
      root.render(
        React.createElement(JarvisHeadCanvas, {
          aiState: "idle",
          lightMode: "dawn",
        }),
      );
    });
    activeRoots.push({ root, container });

    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
