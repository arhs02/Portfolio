/**
 * Text-to-viseme mapper and 60fps mouth-animation state controller.
 * Produces smooth jawOpen, mouthWidth, mouthRound, and audio energy values
 * driven either by SpeechSynthesisUtterance boundary events or an internal timer.
 */

import { getWasmEngineExports, isWasmEngineReady } from "../wasm/engineBridge.js";

const VISEME_CODES = ["SIL", "AA", "EE", "OH", "OO", "MBP", "FF", "TH", "DD"];

const VISEME_TARGETS = {
  SIL: { jawOpen: 0.03, mouthWidth: 0.5, mouthRound: 0.05, energy: 0.04 },
  AA: { jawOpen: 0.88, mouthWidth: 0.62, mouthRound: 0.25, energy: 0.92 },
  EE: { jawOpen: 0.44, mouthWidth: 0.92, mouthRound: 0.05, energy: 0.72 },
  OH: { jawOpen: 0.74, mouthWidth: 0.42, mouthRound: 0.78, energy: 0.85 },
  OO: { jawOpen: 0.5, mouthWidth: 0.28, mouthRound: 0.95, energy: 0.75 },
  MBP: { jawOpen: 0.06, mouthWidth: 0.56, mouthRound: 0.04, energy: 0.24 },
  FF: { jawOpen: 0.22, mouthWidth: 0.66, mouthRound: 0.08, energy: 0.48 },
  TH: { jawOpen: 0.34, mouthWidth: 0.68, mouthRound: 0.14, energy: 0.58 },
  DD: { jawOpen: 0.38, mouthWidth: 0.6, mouthRound: 0.15, energy: 0.55 },
};

function classifyCharPair(ch, next) {
  const pair = `${ch}${next || ""}`;
  if (pair === "oo" || pair === "ou" || pair === "ow" || ch === "u" || ch === "w") {
    return "OO";
  }
  if (pair === "th" || pair === "sh" || pair === "ch") return "TH";
  if (ch === "o") return "OH";
  if (ch === "a") return "AA";
  if (ch === "e" || ch === "i" || ch === "y") return "EE";
  if (ch === "m" || ch === "b" || ch === "p") return "MBP";
  if (ch === "f" || ch === "v") return "FF";
  if (ch === " " || ch === "," || ch === "." || ch === ";" || ch === "!" || ch === "?") {
    return "SIL";
  }
  return "DD";
}

export function buildVisemeTimeline(text, charsPerSecond = 15.5) {
  const clean = String(text || "").toLowerCase();

  if (isWasmEngineReady()) {
    try {
      const wasm = getWasmEngineExports();
      if (wasm?.encode_viseme_timeline) {
        const packed = wasm.encode_viseme_timeline(clean, charsPerSecond);
        if (packed && packed.length >= 1) {
          const totalDurationMs = packed[0];
          const cues = [];
          for (let i = 1; i + 3 < packed.length; i += 4) {
            cues.push({
              charIndex: packed[i],
              startMs: packed[i + 1],
              endMs: packed[i + 2],
              viseme: VISEME_CODES[packed[i + 3]] || "DD",
            });
          }
          return { cues, totalDurationMs };
        }
      }
    } catch {
      // Fallback cleanly to JS timeline builder
    }
  }

  const cues = [];
  let cursorMs = 0;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    const viseme = classifyCharPair(ch, next);
    const isPause = ch === "." || ch === "!" || ch === "?" || ch === "\n";
    const isComma = ch === "," || ch === ";" || ch === ":";
    const durMs = isPause
      ? 240
      : isComma
        ? 140
        : ch === " "
          ? 55
          : Math.round(1000 / charsPerSecond);

    cues.push({
      charIndex: i,
      startMs: cursorMs,
      endMs: cursorMs + durMs,
      viseme,
    });
    cursorMs += durMs;
  }

  return {
    cues,
    totalDurationMs: Math.max(cursorMs, 400),
  };
}

export class VisemeController {
  constructor() {
    this.active = false;
    this.startedAt = 0;
    this.timeline = { cues: [], totalDurationMs: 0 };
    this.syncedCharIndex = -1;
    this.syncedAt = 0;
    this.externalAmplitude = null;
    this.current = { ...VISEME_TARGETS.SIL, viseme: "SIL" };
  }

  start(text) {
    this.timeline = buildVisemeTimeline(text);
    this.startedAt = performance.now();
    this.syncedCharIndex = -1;
    this.syncedAt = this.startedAt;
    this.externalAmplitude = null;
    this.active = true;
  }

  setExternalAmplitude(rms) {
    if (typeof rms === "number" && Number.isFinite(rms)) {
      this.externalAmplitude = Math.max(0, Math.min(1, rms));
    } else {
      this.externalAmplitude = null;
    }
  }

  syncCharIndex(charIndex) {
    if (!this.active || typeof charIndex !== "number") return;
    this.syncedCharIndex = charIndex;
    this.syncedAt = performance.now();
  }

  stop() {
    this.active = false;
    this.syncedCharIndex = -1;
    this.externalAmplitude = null;
  }

  sample(nowMs = performance.now()) {
    let target = VISEME_TARGETS.SIL;
    let viseme = "SIL";

    if (this.active && this.timeline.cues.length > 0) {
      let elapsedMs = nowMs - this.startedAt;

      // If Web Speech boundary events are arriving, snap our time cursor to the matched character
      if (this.syncedCharIndex >= 0 && nowMs - this.syncedAt < 900) {
        const matched = this.timeline.cues[
          Math.min(this.syncedCharIndex, this.timeline.cues.length - 1)
        ];
        if (matched) {
          elapsedMs = matched.startMs + (nowMs - this.syncedAt);
        }
      }

      if (elapsedMs <= this.timeline.totalDurationMs) {
        const cue =
          this.timeline.cues.find(
            (c) => elapsedMs >= c.startMs && elapsedMs <= c.endMs,
          ) || this.timeline.cues[this.timeline.cues.length - 1];

        if (cue) {
          viseme = cue.viseme;
          target = VISEME_TARGETS[viseme] || VISEME_TARGETS.DD;
        }
      }

      // Live real-voice RMS envelope overrides synthetic jaw height cleanly
      if (typeof this.externalAmplitude === "number") {
        const amp = this.externalAmplitude;
        const base = target || VISEME_TARGETS.SIL;
        target = {
          jawOpen: Math.min(1, 0.04 + amp * 0.86),
          mouthWidth: base.mouthWidth,
          mouthRound: base.mouthRound,
          energy: Math.min(1, 0.08 + amp * 0.9),
        };
      }
    }

    // Smooth exponential interpolation for organic 60fps jaw & lip motion
    const alpha = this.active ? 0.36 : 0.18;
    this.current.jawOpen += (target.jawOpen - this.current.jawOpen) * alpha;
    this.current.mouthWidth += (target.mouthWidth - this.current.mouthWidth) * alpha;
    this.current.mouthRound += (target.mouthRound - this.current.mouthRound) * alpha;
    this.current.energy += (target.energy - this.current.energy) * alpha;
    this.current.viseme = viseme;

    return this.current;
  }
}
