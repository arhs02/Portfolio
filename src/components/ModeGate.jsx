import { useRef, useState } from "react";
import { FiArrowRight, FiLock, FiUnlock } from "react-icons/fi";

const BASE_URL = import.meta.env.BASE_URL || "/";
const NORMALIZED_BASE = BASE_URL.endsWith("/") ? BASE_URL : `${BASE_URL}/`;
const OG_CARD_URL = `${NORMALIZED_BASE}og-card.png`;
const HERO_BUST_URL = `${NORMALIZED_BASE}models/rahman-dbz-hero.glb`;

const AI_RECEIPTS = [
  {
    num: "01",
    title: "3D ARKit Talking Bust",
    detail: "Drag-to-orbit DBZ alter-ego & spring-flight transitions",
  },
  {
    num: "02",
    title: "Rust/WASM BM25",
    detail: "Sub-millisecond local retrieval & glass-box inspector",
  },
  {
    num: "03",
    title: "60s Guided Tour",
    detail: "Interactive walkthrough, live chat & voice studio",
  },
];

const PLAIN_LEDGER = [
  { key: "Role", value: "Blovo Animal Health · Full Stack Engineer" },
  { key: "Degree", value: "MS Computer Science · UB SUNY" },
  { key: "Builds", value: "DualWield · L-GRIP · ImmersEstate · Pantry" },
  { key: "Stack", value: "TypeScript · Python · PyTorch · Rust · Postgres" },
];

/**
 * Pure initial-mode resolver supporting explicit URL overrides and session persistence.
 */
// eslint-disable-next-line react-refresh/only-export-components -- Pure deterministic helper exported for unit tests
export function resolveInitialMode(search = "", storedMode = null) {
  try {
    const params = new URLSearchParams(search || "");
    const raw = (params.get("mode") || "").trim().toLowerCase();
    if (raw === "ai" || params.has("bust") || params.get("record") === "1") {
      return "ai";
    }
    if (raw === "plain" || raw === "classic") {
      return "plain";
    }
    if (raw === "gate") {
      return "gate";
    }
  } catch {
    // Ignore malformed query string
  }
  if (storedMode === "ai" || storedMode === "plain") {
    return storedMode;
  }
  return "gate";
}

export default function ModeGate({ onChooseAi, onChoosePlain }) {
  const [hoveredSide, setHoveredSide] = useState(null);
  const prefetchedRef = useRef(false);

  const warmupBustAsset = () => {
    if (prefetchedRef.current || typeof fetch !== "function") return;
    prefetchedRef.current = true;
    try {
      Promise.resolve(fetch(HERO_BUST_URL, { cache: "force-cache" })).catch(
        () => {},
      );
    } catch {
      // Ignore prefetch errors cleanly
    }
  };

  const handleEnterAiSide = () => {
    setHoveredSide("ai");
    warmupBustAsset();
  };

  const handleEnterPlainSide = () => {
    setHoveredSide("plain");
  };

  const aiActive = hoveredSide === "ai";
  const plainActive = hoveredSide === "plain";

  return (
    <div
      className="mg-root"
      data-hovered={hoveredSide || "none"}
      onMouseLeave={() => setHoveredSide(null)}
    >
      <div className="mg-crest" aria-hidden="true">
        <span className="mg-crest-dot" />
        <span className="mg-crest-name">Abdul Rahman Hussain Siddique</span>
        <span className="mg-crest-sep">·</span>
        <span className="mg-crest-sub">Choose your view</span>
      </div>

      {/* Left 50%: Built With AI — Frosted Locked Preview */}
      <button
        type="button"
        className={`mg-pane mg-pane--ai ${
          aiActive ? "mg-pane--expanded" : plainActive ? "mg-pane--compact" : ""
        }`}
        aria-label="Enter Built With AI portfolio experience"
        onMouseEnter={handleEnterAiSide}
        onFocus={handleEnterAiSide}
        onBlur={() => setHoveredSide(null)}
        onClick={onChooseAi}
      >
        <div
          className="mg-ai-art"
          style={{ backgroundImage: `url("${OG_CARD_URL}")` }}
          aria-hidden="true"
        />
        <div className="mg-ai-veil" aria-hidden="true" />

        <div className="mg-content mg-content--ai">
          <div className="mg-lock-pill">
            {aiActive ? <FiUnlock size={11} /> : <FiLock size={11} />}
            <span>
              {aiActive ? (
                "Interactive AI Showcase"
              ) : (
                <>
                  Locked Preview
                  <span className="mg-hover-only"> · Hover to unlock</span>
                </>
              )}
            </span>
          </div>

          <h2 className="mg-title display">
            Built With <span className="display-em text-[#e2b878]">AI</span>
          </h2>
          <p className="mg-subtitle">
            See how far I pushed AI, 3D WebGL, and Rust/WASM.
          </p>

          <div className="mg-reveal mg-ai-trailer">
            {AI_RECEIPTS.map((item) => (
              <div key={item.num} className="mg-receipt-row">
                <span className="mg-receipt-num">{item.num}</span>
                <div className="mg-receipt-copy">
                  <span className="mg-receipt-title">{item.title}</span>
                  <span className="mg-receipt-detail">{item.detail}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="mg-cta mg-cta--ai">
            <span>Enter AI Experience</span>
            <FiArrowRight size={14} className="mg-cta-arrow" />
          </div>
        </div>
      </button>

      <div className="mg-divider" aria-hidden="true" />

      {/* Right 50%: Plain & Direct — Zero-WebGL Editorial Mode */}
      <button
        type="button"
        className={`mg-pane mg-pane--plain ${
          plainActive ? "mg-pane--expanded" : aiActive ? "mg-pane--compact" : ""
        }`}
        aria-label="Open Plain and Direct zero-WebGL portfolio"
        onMouseEnter={handleEnterPlainSide}
        onFocus={handleEnterPlainSide}
        onBlur={() => setHoveredSide(null)}
        onClick={onChoosePlain}
      >
        <div className="mg-plain-grid" aria-hidden="true" />

        <div className="mg-content mg-content--plain">
          <div className="mg-plain-kicker">
            Zero WebGL · Zero AI Gimmicks
          </div>

          <h2 className="mg-title display">
            Plain &amp; <span className="display-em">Direct</span>
          </h2>
          <p className="mg-subtitle">
            Skip the spectacle. Experience, shipped systems, and one-page
            resume.
          </p>

          <div className="mg-reveal mg-plain-ledger">
            {PLAIN_LEDGER.map((row) => (
              <div key={row.key} className="mg-ledger-row">
                <span className="mg-ledger-key">{row.key}</span>
                <span className="mg-ledger-val">{row.value}</span>
              </div>
            ))}
          </div>

          <div className="mg-cta mg-cta--plain">
            <span>Open Plain Portfolio</span>
            <FiArrowRight size={14} className="mg-cta-arrow" />
          </div>
        </div>
      </button>
    </div>
  );
}
