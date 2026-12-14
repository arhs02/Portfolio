import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from "react";
import { FiCpu, FiSliders, FiX } from "react-icons/fi";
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
  { id: "hero", label: "Alter Ego" },
  { id: "experience", label: "Experience" },
  { id: "projects", label: "Projects" },
  { id: "resume", label: "Resume" },
  { id: "skills", label: "Skills" },
  { id: "contact", label: "Contact" },
];

const QUICK_PROMPTS = [
  "Current job at Blovo",
  "Show AI projects",
  "Open DualWield",
  "ImmersEstate demo",
  "View Resume",
  "Contact",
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
  const [engineLabel, setEngineLabel] = useState("Local Hybrid RAG ($0)");
  const [messages, setMessages] = useState(() => [
    {
      id: "welcome",
      role: "assistant",
      text: "Hey — I'm Rahman's 3D AI Alter Ego. Ask me by voice or text about my work at Blovo Animal Health, SUNY, Youro, or projects like DualWield, L-GRIP, and ImmersEstate — and I'll spawn cards or navigate live.",
      time: nowTimeLabel(),
      suggestions: ["Current job at Blovo", "Show AI projects", "View Resume"],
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
      setEngineLabel(result.engine);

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
      {/* Ambient Jarvis grid backdrop */}
      <div className="ae-grid-bg" aria-hidden="true" />

      {/* Top HUD Bar */}
      <header className="ae-topbar">
        <button
          type="button"
          onClick={() => handleUiAction({ view: "hero" })}
          className="ae-brand"
        >
          <span className={`ae-status-dot ae-status-dot--${aiState}`} />
          <span className="font-serif text-xl tracking-wide text-slate-50">
            Rahman<span className="text-sky-300">.AI</span>
          </span>
        </button>

        <nav className="ae-nav" aria-label="Alter Ego sections">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleUiAction({ view: item.id })}
              className={`ae-nav-btn ${
                activeView === item.id ? "ae-nav-btn--active" : ""
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            className="ae-hud-pill"
            title="Configure optional $0 BYOK Gemini Free Tier key"
          >
            <FiCpu size={13} className="text-sky-300" />
            <span className="hidden sm:inline">
              {geminiKey.trim() ? "BYOK Gemini" : "$0 Local RAG"}
            </span>
            <FiSliders size={12} />
          </button>

          <button
            type="button"
            onClick={onSwitchToClassic}
            className="ae-btn-secondary"
          >
            Classic View
          </button>
        </div>
      </header>

      {/* Optional $0 BYOK Gemini Key Popover */}
      {settingsOpen && (
        <div className="ae-settings-popover" role="dialog" aria-label="AI Engine Settings">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-300">
              $0 AI Engine Config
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
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Runs 100% locally at <strong>$0</strong> via BM25 Hybrid RAG + Web Speech API.
            Optionally paste your own free Google AI Studio key (session-only, never persisted to disk) to enhance phrasing with Gemini Flash:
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

      {/* Main Stage: Hero HUD + 3D Head + Dynamic Sub-Pages */}
      <main className={`ae-main ${docked ? "ae-main--stage" : "ae-main--hero"}`}>
        {!docked && (
          <div className="ae-hero-intro">
            <span className="ae-hud-tag">
              <span className={`ae-status-dot ae-status-dot--${aiState}`} />
              Interactive 3D Alter Ego · Voice &amp; Text
            </span>
            <h1 className="mt-3 font-serif text-4xl leading-[1.05] text-slate-50 sm:text-5xl lg:text-6xl">
              Abdul Rahman
              <br />
              <span className="italic text-sky-300">Hussain Siddique</span>
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300">
              Full Stack &amp; AI Engineer in San Francisco. Speak or type in the
              floating iPhone window — I&apos;ll answer with real-time lip-sync
              and spawn interactive cards from my history.
            </p>
          </div>
        )}

        {/* 3D Jarvis Holographic Head (Hero Centerpiece -> Floating Helper Bot) */}
        <JarvisHeadCanvas
          visemeController={visemeController}
          aiState={aiState}
          docked={docked}
          onUndock={() => handleUiAction({ view: "hero" })}
        />

        {/* Dynamic Stage for spawned cards & sub-pages */}
        <DynamicStage
          activeView={activeView}
          spotlight={spotlight}
          onNavigate={(view) => handleUiAction({ view })}
          onOpenCaseStudy={(proj) => setOpenCaseStudy(proj)}
          onAskJarvis={handleSendMessage}
        />
      </main>

      {/* Floating Glassmorphic iPhone Conversation Window */}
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
        engineLabel={engineLabel}
      />

      {/* Existing CaseStudy modal reused seamlessly */}
      <Suspense fallback={null}>
        <CaseStudyLazy
          project={openCaseStudy}
          onClose={() => setOpenCaseStudy(null)}
        />
      </Suspense>
    </div>
  );
}
