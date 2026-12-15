/**
 * $0 Browser-native Web Speech STT (SpeechRecognition) & TTS (SpeechSynthesis).
 * Automatically falls back to timed silent viseme playback when muted or unsupported.
 */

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

function pickJarvisVoice(voices) {
  if (!voices || voices.length === 0) return null;
  const preferred = [
    (v) => /en[-_](GB|US)/i.test(v.lang) && /daniel|oliver|ryan|google uk english male|alex|samantha|natural/i.test(v.name),
    (v) => /en[-_](GB|US)/i.test(v.lang) && !v.localService,
    (v) => /^en/i.test(v.lang),
  ];
  for (const matcher of preferred) {
    const found = voices.find(matcher);
    if (found) return found;
  }
  return voices[0];
}

export function speakWithVisemes({
  text,
  visemeController,
  muted = false,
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

  const finish = () => {
    if (cancelled) return;
    cancelled = true;
    if (fallbackTimer) clearTimeout(fallbackTimer);
    visemeController?.stop();
    onDone?.();
  };

  const startedAt = performance.now();
  visemeController?.start(cleanText);
  onStart?.();

  // Comfortable natural reading/speaking duration so the visitor can follow along
  const readingMs = Math.min(
    Math.max(cleanText.length * 64, 4200),
    14000,
  );

  if (muted || !isSpeechSynthesisSupported()) {
    fallbackTimer = setTimeout(finish, readingMs);
    return () => {
      cancelled = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      visemeController?.stop();
    };
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(cleanText);
    const voices = window.speechSynthesis.getVoices();
    const chosen = pickJarvisVoice(voices);
    if (chosen) utterance.voice = chosen;
    utterance.rate = 0.92;
    utterance.pitch = 0.96;

    const completeOrPace = () => {
      if (cancelled) return;
      const elapsed = performance.now() - startedAt;
      // Guard against premature onend/onerror events (e.g. blocked audio or headless speech errors)
      if (elapsed < 700) {
        if (fallbackTimer) clearTimeout(fallbackTimer);
        fallbackTimer = setTimeout(
          finish,
          Math.max(readingMs - elapsed, 1500),
        );
        return;
      }
      finish();
    };

    utterance.onboundary = (event) => {
      if (!cancelled && typeof event.charIndex === "number") {
        visemeController?.syncCharIndex(event.charIndex);
      }
    };
    utterance.onend = completeOrPace;
    utterance.onerror = () => {
      if (cancelled) return;
      const elapsed = performance.now() - startedAt;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(
        finish,
        Math.max(readingMs - elapsed, 1500),
      );
    };

    // Safety timer in case a browser swallows onend
    fallbackTimer = setTimeout(finish, Math.max(readingMs + 6000, 20000));
    window.speechSynthesis.speak(utterance);

    return () => {
      cancelled = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speech cancel errors
      }
      visemeController?.stop();
    };
  } catch {
    fallbackTimer = setTimeout(finish, readingMs);
    return () => {
      cancelled = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      visemeController?.stop();
    };
  }
}
