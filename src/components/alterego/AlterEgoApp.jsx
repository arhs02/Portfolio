import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from "react";
import { motion as Motion } from "framer-motion";
import { FiArrowUpRight, FiX } from "react-icons/fi";
import JarvisHeadCanvas from "./JarvisHeadCanvas.jsx";
import IPhoneChatWindow from "./IPhoneChatWindow.jsx";
import DynamicStage from "./DynamicStage.jsx";
import { askAlterEgo } from "../../ai/alterEgoAgent.js";
import { VisemeController } from "../../ai/visemeDriver.js";
import {
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  speakWithVisemes,
} from "../../ai/voiceEngine.js";
import projects from "../../data/projects.js";
import "../../alterego.css";

const CaseStudyLazy = lazy(() => import("../CaseStudy.jsx"));

const NAV_ITEMS = [
  { id: "hero", label: "Overview" },
  { id: "projects", label: "Work" },
  { id: "experience", label: "Experience" },
  { id: "resume", label: "Resume" },
  { id: "skills", label: "Skills" },
  { id: "contact", label: "Contact" },
];

const QUICK_PROMPTS = [
  "Blovo Animal Health",
  "Selected AI work",
  "DualWield",
  "ImmersEstate",
  "Resume",
  "Get in touch",
];

function nowTimeLabel() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AlterEgoApp({ onSwitchToClassic }) {
  const [activeView, setActiveView] = useState("hero");
  const [spotlight, setSpotlight] = useState(null);
  const [openCaseStudy, setOpenCaseStudy] = useState(null);
  const [aiState, setAiState] = useState("idle");
  const [muted, setMuted] = useState(false);
  const [chatCollapsed, setChatCollapsed] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [geminiKey, setGeminiKey] = useState(() => {
    try {
      return sessionStorage.getItem("ae_gemini_key") || "";
    } catch {
      return "";
    }
  });
  const [messages, setMessages] = useState(() => [
    {
      id: "welcome",
      role: "assistant",
      text: "Hi, I'm Rahman. Ask me by voice or text about my work at Blovo Animal Health, SUNY, Youro, or projects like DualWield and ImmersEstate.",
      time: nowTimeLabel(),
      suggestions: ["Blovo Animal Health", "Selected AI work", "Resume"],
    },
  ]);

  const visemeController = useMemo(() => new VisemeController(), []);
  const stopSpeechRef = useRef(null);
  const recognizerRef = useRef(null);
  const sttSupported = useMemo(() => isSpeechRecognitionSupported(), []);

  useEffect(() => {
    return () => {
      stopSpeechRef.current?.();
      try {
        recognizerRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  const handleSaveGeminiKey = (nextKey) => {
    setGeminiKey(nextKey);
    try {
      if (nextKey.trim()) {
        sessionStorage.setItem("ae_gemini_key", nextKey.trim());
      } else {
        sessionStorage.removeItem("ae_gemini_key");
      }
    } catch {
      // Ignore storage errors
    }
  };

  const handleUiAction = useCallback((action) => {
    if (!action) return;
    if (action.view === "hero") {
      setSpotlight(null);
      setActiveView("hero");
      return;
    }
    if (action.view === "spotlight") {
      setSpotlight(action);
      setActiveView("spotlight");
      if (action.openCaseStudyTitle) {
        const found = projects.find((p) => p.title === action.openCaseStudyTitle);
        if (found) setOpenCaseStudy(found);
      }
      return;
    }
    setSpotlight(null);
    setActiveView(action.view);
  }, []);

  const handleSendMessage = useCallback(
    async (rawText) => {
      const text = String(rawText || "").trim();
      if (!text) return;

      stopSpeechRef.current?.();
      const userMsg = {
        id: `u-${Date.now()}`,
        role: "user",
        text,
        time: nowTimeLabel(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setAiState("thinking");

      const result = await askAlterEgo(text, { geminiKey });

      const assistantMsg = {
        id: `a-${Date.now() + 1}`,
        role: "assistant",
        text: result.reply,
        toolCall: result.toolCall,
        suggestions: result.suggestions,
        time: nowTimeLabel(),
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (result.uiAction) {
        handleUiAction(result.uiAction);
      }

      stopSpeechRef.current = speakWithVisemes({
        text: result.reply,
        visemeController,
        muted,
        onStart: () => setAiState("speaking"),
        onDone: () => setAiState("idle"),
      });
    },
    [geminiKey, handleUiAction, muted, visemeController],
  );

  const handleToggleMic = useCallback(() => {
    if (!sttSupported) return;

    if (isListening) {
      try {
        recognizerRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      setIsListening(false);
      setInterimTranscript("");
      setAiState("idle");
      return;
    }

    stopSpeechRef.current?.();
    const rec = createSpeechRecognizer({
      onInterim: (partial) => setInterimTranscript(partial),
      onResult: (finalText) => {
        setInterimTranscript("");
        setIsListening(false);
        handleSendMessage(finalText);
      },
      onError: () => {
        setInterimTranscript("");
        setIsListening(false);
        setAiState("idle");
      },
      onEnd: () => {
        setIsListening(false);
        setInterimTranscript("");
      },
    });

    if (rec) {
      recognizerRef.current = rec;
      setIsListening(true);
      setAiState("listening");
      try {
        rec.start();
      } catch {
        setIsListening(false);
        setAiState("idle");
      }
    }
  }, [handleSendMessage, isListening, sttSupported]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (next) {
        try {
          window.speechSynthesis?.cancel();
        } catch {
          // Ignore cancel errors
        }
      }
      return next;
    });
  }, []);

  const docked = activeView !== "hero";

  return (
    <div className="ae-root">
      {/* Subtle architectural gallery light falloff */}
      <div className="ae-ambient-wash" aria-hidden="true" />

      {/* Editorial Top Bar */}
      <header className="ae-topbar">
        <button
          type="button"
          onClick={() => handleUiAction({ view: "hero" })}
          className="ae-brand"
        >
          <span className={`ae-status-dot ae-status-dot--${aiState}`} />
          <span className="font-serif text-xl tracking-tight text-stone-900">
            Rahman Hussain
          </span>
        </button>

        <nav className="ae-nav" aria-label="Portfolio sections">
          {NAV_ITEMS.map((item) => {
            const isActive =
              activeView === item.id ||
              (activeView === "spotlight" && item.id === "projects");
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleUiAction({ view: item.id })}
                className={`ae-nav-btn ${isActive ? "ae-nav-btn--active" : ""}`}
              >
                <span>{item.label}</span>
                {isActive && (
                  <Motion.span
                    layoutId="aeNavLine"
                    className="ae-nav-underline"
                    transition={{ type: "spring", stiffness: 360, damping: 32 }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onSwitchToClassic}
          className="ae-btn-secondary"
        >
          Classic
        </button>
      </header>

      {/* Optional session-only Gemini BYOK key popover (opened quietly from iPhone header) */}
      {settingsOpen && (
        <div
          className="ae-settings-popover"
          role="dialog"
          aria-label="Optional Gemini key"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8a6a3f]">
              Optional Response Model
            </h3>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="ae-icon-btn"
              aria-label="Close settings"
            >
              <FiX size={13} />
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-stone-600">
            Answers run locally by default. Optionally paste a personal Gemini API
            key (kept in this browser session only) for natural-language phrasing:
          </p>
          <input
            type="password"
            value={geminiKey}
            onChange={(e) => handleSaveGeminiKey(e.target.value)}
            placeholder="Optional Gemini API key…"
            className="ae-search-input mt-3 !pl-3"
          />
          <div className="mt-3 flex justify-end gap-2">
            {geminiKey && (
              <button
                type="button"
                onClick={() => handleSaveGeminiKey("")}
                className="ae-btn-secondary"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="ae-btn-primary"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Main Stage */}
      <main className={`ae-main ${docked ? "ae-main--stage" : "ae-main--hero"}`}>
        {!docked && (
          <Motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="ae-hero-intro"
          >
            <p className="ae-section-kicker">San Francisco · Software Engineer</p>
            <h1 className="mt-3 font-serif text-4xl leading-[1.03] text-stone-900 sm:text-5xl lg:text-[3.5rem]">
              Abdul Rahman
              <br />
              <span className="italic text-[#8a6a3f]">Hussain Siddique</span>
            </h1>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-stone-600">
              Full stack and AI systems engineer. Ask by voice or text on the
              right — explore my experience, browse 29 projects, or pull up my
              resume.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 xl:justify-start">
              <button
                type="button"
                onClick={() => handleUiAction({ view: "projects" })}
                className="ae-btn-primary inline-flex items-center gap-1.5"
              >
                Explore work <FiArrowUpRight size={13} />
              </button>
              <button
                type="button"
                onClick={() => handleUiAction({ view: "experience" })}
                className="ae-btn-secondary"
              >
                Experience
              </button>
              <button
                type="button"
                onClick={() => handleUiAction({ view: "resume" })}
                className="ae-btn-secondary"
              >
                Resume
              </button>
            </div>
          </Motion.div>
        )}

        {/* Museum-Lit 3D Bust */}
        <JarvisHeadCanvas
          visemeController={visemeController}
          aiState={aiState}
          docked={docked}
          onUndock={() => handleUiAction({ view: "hero" })}
        />

        {/* Editorial Dynamic Stage */}
        <DynamicStage
          activeView={activeView}
          spotlight={spotlight}
          onNavigate={(view) => handleUiAction({ view })}
          onOpenCaseStudy={(proj) => setOpenCaseStudy(proj)}
          onAskPrompt={handleSendMessage}
        />
      </main>

      {/* Frosted iPhone Conversation Sheet */}
      <IPhoneChatWindow
        messages={messages}
        aiState={aiState}
        muted={muted}
        onToggleMute={handleToggleMute}
        isListening={isListening}
        sttSupported={sttSupported}
        interimTranscript={interimTranscript}
        onToggleMic={handleToggleMic}
        onSendMessage={handleSendMessage}
        quickPrompts={QUICK_PROMPTS}
        collapsed={chatCollapsed}
        onToggleCollapse={() => setChatCollapsed((v) => !v)}
        onToggleSettings={() => setSettingsOpen((v) => !v)}
      />

      <Suspense fallback={null}>
        <CaseStudyLazy
          project={openCaseStudy}
          onClose={() => setOpenCaseStudy(null)}
        />
      </Suspense>
    </div>
  );
}
