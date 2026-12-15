import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  getWasmEngineBackend,
  getWasmEngineExports,
  initWasmEngineSync,
  isWasmEngineReady,
  resetWasmEngineForTests,
} from "../src/wasm/engineBridge.js";
import {
  getLastSearchTelemetry,
  searchKnowledge,
} from "../src/ai/knowledgeIndex.js";
import { buildVisemeTimeline } from "../src/ai/visemeDriver.js";

describe("Rust/WebAssembly compute engine integration", () => {
  beforeAll(() => {
    const wasmPath = resolve("src/wasm/pkg/portfolio_engine_bg.wasm");
    const wasmBytes = readFileSync(wasmPath);
    initWasmEngineSync(wasmBytes);
  });

  afterAll(() => {
    resetWasmEngineForTests();
  });

  it("initializes compiled WASM exports synchronously and reports rust-wasm backend", () => {
    expect(isWasmEngineReady()).toBe(true);
    expect(getWasmEngineBackend()).toBe("rust-wasm");
    const exports = getWasmEngineExports();
    expect(exports?.engine_version()).toBe("portfolio-engine-wasm 0.1.0");
  });

  it("ranks DualWield, L-GRIP, and Blovo Animal Health first with microsecond Rust BM25 telemetry", () => {
    const dw = searchKnowledge("DualWield blind review", 3);
    expect(dw[0]?.doc?.title).toBe("DualWield");
    expect(getLastSearchTelemetry().backend).toBe("rust-wasm");
    expect(getLastSearchTelemetry().retrievalUs).toBeGreaterThanOrEqual(0);

    const lgrip = searchKnowledge("L-GRIP HDFS logs", 3);
    expect(lgrip[0]?.doc?.title).toBe("L-GRIP");

    const blovo = searchKnowledge("Blovo Animal Health", 3);
    expect(blovo[0]?.doc?.title).toContain("Blovo Animal Health");
  });

  it("computes RMS amplitude envelopes and encodes phoneme viseme timelines in Rust/WASM", () => {
    const wasm = getWasmEngineExports();
    const silence = new Uint8Array([128, 128, 128, 128]);
    const loud = new Uint8Array([0, 255, 0, 255]);
    expect(wasm.compute_rms_envelope(silence, 3.4)).toBe(0);
    expect(wasm.compute_rms_envelope(loud, 3.4)).toBeGreaterThan(0.5);

    const timeline = buildVisemeTimeline("hello!", 15.5);
    expect(timeline.cues.length).toBe(6);
    expect(timeline.cues[5].viseme).toBe("SIL");
    expect(timeline.cues[5].endMs - timeline.cues[5].startMs).toBe(240);
    expect(timeline.totalDurationMs).toBeGreaterThanOrEqual(400);
  });

  it("renders valid packed Salar de Uyuni ASCII frames in Rust/WASM", () => {
    const wasm = getWasmEngineExports();
    const frame = wasm.render_uyuni_ascii_frame(24, 14, 1.0, 1.15, false);
    expect(frame.length).toBe(24 * 14 * 4);
    for (let i = 0; i < frame.length; i += 4) {
      expect(frame[i]).toBeGreaterThanOrEqual(0);
      expect(frame[i]).toBeLessThan(16);
    }
  });
});
