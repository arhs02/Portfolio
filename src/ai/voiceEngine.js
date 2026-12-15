/**
 * $0 Real-voice audio engine + Web Speech STT recognition.
 *
 * Replaces synthetic browser TTS by default: looks up real recorded audio clips
 * (IndexedDB Voice Studio or static public/audio/manifest.json) and drives
 * real-time 3D jaw/lip visemes via Web Audio AnalyserNode. When no clip exists yet,
 * falls back cleanly to silent timed callout display (zero robotic voice).
 */

import { resolveVoiceClipUrl } from "./voiceStudioStore.js";
import { getWasmEngineExports, isWasmEngineReady } from "../wasm/engineBridge.js";

export function isSpeechRecognitionSupported() {
  if (typeof window === "undefined") return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function isSpeechSynthesisSupported() {
  if (typeof window === "undefined") return false;
  return "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance !== "undefined";
}

export function createSpeechRecognizer({ onInterim, onResult, onError, onEnd }) {
  if (!isSpeechRecognitionSupported()) return null;

  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const recognition = new Recognition();
  recognition.lang = "en-US";
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  recognition.continuous = false;

  recognition.onresult = (event) => {
    let interim = "";
    let finalText = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const chunk = event.results[i][0]?.transcript || "";
      if (event.results[i].isFinal) {
        finalText += chunk;
      } else {
        interim += chunk;
      }
    }
    if (interim && onInterim) onInterim(interim.trim());
    if (finalText && onResult) onResult(finalText.trim());
  };

  recognition.onerror = (event) => {
    if (onError) onError(event.error || "speech_error");
  };

  recognition.onend = () => {
    if (onEnd) onEnd();
  };

  return recognition;
}

function playClipWithLipSync(resolved, visemeController, readingMs, onFinish) {
  let disposed = false;
  let audio = null;
  let audioCtx = null;
  let analyserRaf = 0;
  let safetyTimer = null;

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    if (safetyTimer) clearTimeout(safetyTimer);
    if (analyserRaf) cancelAnimationFrame(analyserRaf);
    visemeController?.setExternalAmplitude?.(null);
    if (audio) {
      try {
        audio.pause();
        audio.src = "";
      } catch {
        // Ignore cleanup errors
      }
    }
    if (audioCtx) {
      try {
        audioCtx.close?.();
      } catch {
        // Ignore AudioContext close errors
      }
    }
    if (resolved.isObjectUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      try {
        URL.revokeObjectURL(resolved.url);
      } catch {
        // Ignore revoke errors
      }
    }
  };

  const finishOnce = () => {
    if (disposed) return;
    cleanup();
    onFinish();
  };

  try {
    audio = new window.Audio(resolved.url);
    audio.crossOrigin = "anonymous";

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      try {
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaElementSource(audio);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyser.connect(audioCtx.destination);
        const bins = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          if (disposed) return;
          analyser.getByteTimeDomainData(bins);
          let amp = 0;
          const wasm = isWasmEngineReady() ? getWasmEngineExports() : null;
          if (wasm?.compute_rms_envelope) {
            amp = wasm.compute_rms_envelope(bins, 3.4);
          } else {
            let sumSq = 0;
            for (let i = 0; i < bins.length; i++) {
              const norm = (bins[i] - 128) / 128;
              sumSq += norm * norm;
            }
            const rms = Math.sqrt(sumSq / bins.length);
            amp = Math.min(1, rms * 3.4);
          }
          visemeController?.setExternalAmplitude?.(amp);
          analyserRaf = requestAnimationFrame(tick);
        };
        analyserRaf = requestAnimationFrame(tick);
      } catch {
        // Play cleanly even if Web Audio analyser cannot attach
      }
    }

    audio.onended = finishOnce;
    audio.onerror = finishOnce;
    safetyTimer = setTimeout(finishOnce, Math.max(readingMs + 8000, 22000));

    const playPromise = audio.play?.();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        // Autoplay blocked -> keep callout visible silently for readingMs
        if (!disposed) {
          if (safetyTimer) clearTimeout(safetyTimer);
          safetyTimer = setTimeout(finishOnce, readingMs);
        }
      });
    }
  } catch {
    safetyTimer = setTimeout(finishOnce, readingMs);
  }

  return cleanup;
}

export function speakWithVisemes({
  text,
  clipId = null,
  visemeController,
  muted = false,
  allowBrowserTts = false,
  onStart,
  onDone,
}) {
  const cleanText = String(text || "").replace(/[*_`#]+/g, "").trim();
  if (!cleanText) {
    onDone?.();
    return () => {};
  }

  let cancelled = false;
  let fallbackTimer = null;
  let stopAudioClip = null;

  const finish = () => {
    if (cancelled) return;
    cancelled = true;
    if (fallbackTimer) clearTimeout(fallbackTimer);
    stopAudioClip?.();
    visemeController?.stop?.();
    onDone?.();
  };

  visemeController?.start?.(cleanText);
  onStart?.();

  const readingMs = Math.min(
    Math.max(cleanText.length * 58, 3200),
    10000,
  );

  // Silent callout/viseme mode when muted or before any human recording exists
  if (muted) {
    fallbackTimer = setTimeout(finish, readingMs);
    return () => {
      cancelled = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      visemeController?.stop?.();
    };
  }

  const startNoClipFallback = () => {
    if (cancelled) return;
    if (allowBrowserTts && isSpeechSynthesisSupported()) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new window.SpeechSynthesisUtterance(cleanText);
        utterance.rate = 0.96;
        utterance.onend = finish;
        utterance.onerror = () => {
          if (!cancelled) {
            if (fallbackTimer) clearTimeout(fallbackTimer);
            fallbackTimer = setTimeout(finish, readingMs);
          }
        };
        fallbackTimer = setTimeout(finish, Math.max(readingMs + 5000, 18000));
        window.speechSynthesis.speak(utterance);
      } catch {
        fallbackTimer = setTimeout(finish, readingMs);
      }
      return;
    }
    fallbackTimer = setTimeout(finish, readingMs);
  };

  // Prefer real recorded audio clip (IndexedDB local recording or static public/audio clip)
  if (clipId && typeof window !== "undefined" && typeof window.Audio === "function") {
    resolveVoiceClipUrl(clipId)
      .then((resolved) => {
        if (cancelled) {
          if (resolved?.isObjectUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
            try {
              URL.revokeObjectURL(resolved.url);
            } catch {
              // Ignore revoke errors
            }
          }
          return;
        }
        if (resolved?.url) {
          stopAudioClip = playClipWithLipSync(resolved, visemeController, readingMs, finish);
          return;
        }
        startNoClipFallback();
      })
      .catch(() => {
        startNoClipFallback();
      });

    return () => {
      cancelled = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      stopAudioClip?.();
      try {
        if (allowBrowserTts && isSpeechSynthesisSupported()) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // Ignore cancel errors
      }
      visemeController?.stop?.();
    };
  }

  startNoClipFallback();
  return () => {
    cancelled = true;
    if (fallbackTimer) clearTimeout(fallbackTimer);
    try {
      if (allowBrowserTts && isSpeechSynthesisSupported()) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore cancel errors
    }
    visemeController?.stop?.();
  };
}
