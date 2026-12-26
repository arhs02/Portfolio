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
      {/* Left 50%: Built With AI — Dark Studio Locked Preview */}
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
          <div className="mg-ai-eyebrow">Rahman Hussain · AI Build</div>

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

          <h2 className="mg-title mg-title--ai display">
            Built With <span className="display-em text-[#e2b878]">AI</span>
          </h2>
          <p className="mg-subtitle mg-subtitle--ai">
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

      {/* Center Seam: Crisp 1px divider + centered OR badge */}
      <div className="mg-divider" aria-hidden="true">
        <span className="mg-or-badge">OR</span>
      </div>

      {/* Right 50%: Plain HTML Personal Page */}
      <button
        type="button"
        className={`mg-pane mg-pane--plain ${
          plainActive ? "mg-pane--expanded" : aiActive ? "mg-pane--compact" : ""
        }`}
        aria-label="Open plain portfolio"
        onMouseEnter={handleEnterPlainSide}
        onFocus={handleEnterPlainSide}
        onBlur={() => setHoveredSide(null)}
        onClick={onChoosePlain}
      >
        <div className="mg-content mg-content--plain">
          <h2 className="mg-plain-name">Abdul Rahman Hussain Siddique</h2>
          <p className="mg-plain-bio">
            Software engineer in San Francisco. Currently full stack at Blovo
            Animal Health. MS in Computer Science, University at Buffalo.
          </p>

          <ul className="mg-plain-list">
            <li>Experience: Blovo Animal Health, SUNY Research, Youro, Goodz</li>
            <li>Projects: DualWield, L-GRIP, ImmersEstate, Pantry</li>
            <li>Resume: One-page PDF</li>
          </ul>

          <span className="mg-plain-link">Open plain site</span>
        </div>
      </button>
    </div>
  );
}
