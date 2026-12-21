import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as THREE from "three";

const { mockLoadAsync } = vi.hoisted(() => ({
  mockLoadAsync: vi.fn(),
}));

vi.mock("three", async (importOriginal) => {
  const actual = await importOriginal();
  class MockWebGLRenderer {
    constructor() {
      this.domElement = document.createElement("canvas");
      this.toneMapping = 0;
      this.toneMappingExposure = 1;
      this.outputColorSpace = "";
    }
    getContext() {
      return {};
    }
    setPixelRatio() {}
    setClearColor() {}
    setSize() {}
    render() {}
    dispose() {}
  }
  class MockPMREMGenerator {
    fromScene() {
      return {
        texture: { dispose: vi.fn() },
        dispose: vi.fn(),
      };
    }
    dispose() {}
  }
  return {
    ...actual,
    WebGLRenderer: MockWebGLRenderer,
    PMREMGenerator: MockPMREMGenerator,
  };
});

vi.mock("three/addons/environments/RoomEnvironment.js", () => ({
  RoomEnvironment: class MockRoomEnvironment {
    dispose() {}
  },
}));

vi.mock("three/addons/loaders/GLTFLoader.js", () => ({
  GLTFLoader: class MockGLTFLoader {
    loadAsync(url) {
      return mockLoadAsync(url);
    }
  },
}));

import JarvisHeadCanvas, {
  resolveBustUrl,
  rimColorsForLightMode,
  applyArkitMorphs,
} from "../src/components/alterego/JarvisHeadCanvas.jsx";

globalThis.React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const activeRoots = [];

function createMockGltfScene() {
  const gltfScene = new THREE.Group();
  gltfScene.scale.set(0.5, 0.5, 0.5);

  const geo = new THREE.BoxGeometry(1, 2, 1);
  const geoDisposeSpy = vi.spyOn(geo, "dispose");
  const texDisposeSpy = vi.fn();
  const mat = new THREE.MeshStandardMaterial();
  mat.map = { isTexture: true, dispose: texDisposeSpy };
  const matDisposeSpy = vi.spyOn(mat, "dispose");

  const mesh = new THREE.Mesh(geo, mat);
  mesh.morphTargetInfluences = [0, 0, 0];
  mesh.morphTargetDictionary = {
    jawOpen: 0,
    eyeBlinkLeft: 1,
    browInnerUp: 2,
  };
  gltfScene.add(mesh);

  return {
    gltf: { scene: gltfScene },
    mesh,
    geoDisposeSpy,
    matDisposeSpy,
    texDisposeSpy,
  };
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  mockLoadAsync.mockReset();
  vi.stubGlobal(
    "ResizeObserver",
    class MockResizeObserver {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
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

function mountBustCanvas(props = {}) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(React.createElement(JarvisHeadCanvas, props));
  });
  activeRoots.push({ root, container });
  return { root, container };
}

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
    expect(
      resolveBustUrl("?bust=https://cdn.example.com/bust.glb", undefined),
    ).toBe("https://cdn.example.com/bust.glb");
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
    expect(
      resolveBustUrl("?bust=//evil.example/bust.glb", undefined),
    ).toBeNull();
    expect(
      resolveBustUrl("?bust=\\\\evil.example\\bust.glb", undefined),
    ).toBeNull();
    expect(
      resolveBustUrl("?bust=\\/evil.example/bust.glb", undefined),
    ).toBeNull();
    expect(
      resolveBustUrl("?bust=/\\evil.example/bust.glb", undefined),
    ).toBeNull();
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

    const dawnRgb = parseRgb(dawn.rimHex);
    expect(dawnRgb.r).toBeGreaterThan(dawnRgb.g);
    expect(dawnRgb.r).toBeGreaterThan(dawnRgb.b);

    const dayRgb = parseRgb(day.rimHex);
    expect(dayRgb.b).toBeGreaterThanOrEqual(dayRgb.r);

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

  it("clamps out-of-range inputs, adapts brow morphs, and maps anatomical gaze directions", () => {
    const dict = {
      jawOpen: 0,
      eyeBlinkLeft: 1,
      browInnerUp: 2,
      browDownLeft: 3,
      browDownRight: 4,
      eyeLookOutLeft: 5,
      eyeLookInRight: 6,
      eyeLookInLeft: 7,
      eyeLookOutRight: 8,
    };
    const listening = new Array(9).fill(0);
    const thinking = new Array(9).fill(0);
    const idle = new Array(9).fill(0);

    applyArkitMorphs(listening, dict, {
      jawOpen: 1.8,
      blinkWave: -0.3,
      isListening: true,
      isThinking: false,
      gazeX: 0.03,
    });
    applyArkitMorphs(thinking, dict, {
      jawOpen: 0,
      blinkWave: 0,
      isListening: false,
      isThinking: true,
      gazeX: -0.03,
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

    // +X gaze (viewer right / avatar anatomical left) turns left eye outward & right eye inward
    expect(listening[5]).toBeGreaterThan(0);
    expect(listening[6]).toBeGreaterThan(0);
    expect(listening[7]).toBe(0);
    expect(listening[8]).toBe(0);

    // -X gaze (viewer left / avatar anatomical right) turns left eye inward & right eye outward
    expect(thinking[7]).toBeGreaterThan(0);
    expect(thinking[8]).toBeGreaterThan(0);
    expect(thinking[5]).toBe(0);
    expect(thinking[6]).toBe(0);

    expect(() => applyArkitMorphs(null, dict, {})).not.toThrow();
    expect(() => applyArkitMorphs(idle, null, {})).not.toThrow();
  });
});

describe("JarvisHeadCanvas guarded GLB pipeline & unmount disposal", () => {
  it("reaches resolveBustUrl in WebGL mount and makes zero fetch calls when unconfigured", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const { container } = mountBustCanvas({
      aiState: "idle",
      lightMode: "dawn",
    });

    expect(container.querySelector(".ae-head-canvas-mount")).not.toBeNull();
    expect(container.querySelector(".ae-head-fallback")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(mockLoadAsync).not.toHaveBeenCalled();
  });

  it("performs HEAD probe, loads GLB, preserves baked scene scale, drives morphs, and disposes on unmount", async () => {
    let rafCallback = null;
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn((cb) => {
        rafCallback = cb;
        return 1;
      }),
    );

    const fetchSpy = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchSpy);

    const { gltf, mesh, geoDisposeSpy, matDisposeSpy, texDisposeSpy } =
      createMockGltfScene();
    mockLoadAsync.mockResolvedValue(gltf);

    const visemeController = {
      sample: () => ({
        jawOpen: 0.72,
        mouthWidth: 0.65,
        mouthRound: 0.15,
        energy: 0.8,
      }),
    };

    const { root, container } = mountBustCanvas({
      aiState: "speaking",
      lightMode: "dusk",
      bustUrl: "/models/custom-bust.glb",
      visemeController,
    });

    await flushMicrotasks();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith("/models/custom-bust.glb", {
      method: "HEAD",
      signal: expect.any(AbortSignal),
    });
    expect(mockLoadAsync).toHaveBeenCalledWith("/models/custom-bust.glb");
    // Baked scene scale inside neutral parent wrapper remains untouched
    expect(gltf.scene.scale.x).toBeCloseTo(0.5, 5);

    expect(typeof rafCallback).toBe("function");
    act(() => {
      rafCallback(1000);
    });
    expect(mesh.morphTargetInfluences[0]).toBeCloseTo(0.72, 5);
    expect(mesh.morphTargetInfluences[2]).toBeGreaterThan(0);

    act(() => {
      root.unmount();
    });
    container.remove();
    activeRoots.pop();

    expect(geoDisposeSpy).toHaveBeenCalled();
    expect(matDisposeSpy).toHaveBeenCalled();
    expect(texDisposeSpy).toHaveBeenCalled();
  });

  it("hides procedural stone head and pedestal meshes when a GLB bust URL is configured", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchSpy);
    const { gltf } = createMockGltfScene();
    mockLoadAsync.mockResolvedValue(gltf);

    const { container } = mountBustCanvas({
      aiState: "idle",
      lightMode: "day",
      bustUrl: "/models/rahman-dbz-hero.glb",
    });

    await flushMicrotasks();

    expect(fetchSpy).toHaveBeenCalledWith("/models/rahman-dbz-hero.glb", {
      method: "HEAD",
      signal: expect.any(AbortSignal),
    });
    expect(mockLoadAsync).toHaveBeenCalledWith("/models/rahman-dbz-hero.glb");
    expect(container.querySelector(".ae-drag-hint")).not.toBeNull();
  });

  it("skips GLTFLoader when HEAD returns non-ok (404) without throwing", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({ ok: false, status: 404 });
    vi.stubGlobal("fetch", fetchSpy);

    mountBustCanvas({
      aiState: "idle",
      lightMode: "day",
      bustUrl: "/models/missing.glb",
    });

    await flushMicrotasks();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(mockLoadAsync).not.toHaveBeenCalled();
  });

  it("aborts HEAD on early unmount and disposes late GLTFLoader result if unmounted mid-load", async () => {
    // Part 1: unmount while HEAD is still pending
    let capturedSignal = null;
    let resolveHead;
    const headPromise = new Promise((res) => {
      resolveHead = res;
    });
    const fetchSpy = vi.fn((_url, init) => {
      capturedSignal = init.signal;
      return headPromise;
    });
    vi.stubGlobal("fetch", fetchSpy);

    const first = mountBustCanvas({
      bustUrl: "/models/pending-head.glb",
    });

    expect(capturedSignal.aborted).toBe(false);
    act(() => {
      first.root.unmount();
    });
    first.container.remove();
    activeRoots.pop();

    expect(capturedSignal.aborted).toBe(true);
    resolveHead({ ok: true });
    await flushMicrotasks();
    expect(mockLoadAsync).not.toHaveBeenCalled();

    // Part 2: unmount after HEAD succeeds while GLTFLoader.loadAsync is still pending
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    let resolveGltf;
    mockLoadAsync.mockReturnValue(
      new Promise((res) => {
        resolveGltf = res;
      }),
    );

    const { gltf, geoDisposeSpy, matDisposeSpy, texDisposeSpy } =
      createMockGltfScene();

    const second = mountBustCanvas({
      bustUrl: "/models/pending-glb.glb",
    });
    await flushMicrotasks();
    expect(mockLoadAsync).toHaveBeenCalledTimes(1);

    act(() => {
      second.root.unmount();
    });
    second.container.remove();
    activeRoots.pop();

    resolveGltf(gltf);
    await flushMicrotasks();

    expect(geoDisposeSpy).toHaveBeenCalled();
    expect(matDisposeSpy).toHaveBeenCalled();
    expect(texDisposeSpy).toHaveBeenCalled();
  });
});
