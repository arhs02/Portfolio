import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from "react";
import { AnimatePresence, motion as Motion } from "framer-motion";
import {
  FiArrowUpRight,
  FiChevronLeft,
  FiChevronRight,
  FiCompass,
  FiCpu,
  FiMenu,
  FiMic,
  FiPause,
  FiPlay,
  FiSearch,
  FiSquare,
  FiSun,
  FiX,
} from "react-icons/fi";
import JarvisHeadCanvas from "./JarvisHeadCanvas.jsx";
import IPhoneChatWindow from "./IPhoneChatWindow.jsx";
import DynamicStage from "./DynamicStage.jsx";
import SpeechCalloutCloud from "./SpeechCalloutCloud.jsx";
import BrainInspectorDrawer from "./BrainInspectorDrawer.jsx";
import CommandPalette from "./CommandPalette.jsx";
import VoiceStudioModal from "./VoiceStudioModal.jsx";
import AsciiLakesideScene from "../AsciiLakesideScene.jsx";
import { askAlterEgo, narrateCheckpoint } from "../../ai/alterEgoAgent.js";
import { VisemeController } from "../../ai/visemeDriver.js";
import {
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  speakWithVisemes,
} from "../../ai/voiceEngine.js";
import {
  listLocalVoiceClipIds,
  loadStaticVoiceManifest,
} from "../../ai/voiceStudioStore.js";
import {
  BASE_STAGE_SIZE,
  getZoneBustPose,
  getZoneCameraPan,
  getZoneStageLayout,
} from "./worldStageConfig.js";
import { ViewportCheckpointObserver } from "../../ai/tourDirector.js";
import {
  GUIDED_TOUR_STOPS,
  getCheckpointById,
  getCheckpointForProject,
  projectCheckpointId,
} from "../../ai/checkpoints.js";
import experience from "../../data/experience.js";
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

const BASE_URL = import.meta.env.BASE_URL || "/";
const DEFAULT_BUST_URL = `${BASE_URL.replace(/\/$/, "")}/models/rahman-dbz-hero.glb`;

const QUICK_PROMPTS = [
  "Take a 60s tour",
  "Blovo Animal Health",
  "Selected AI work",
  "DualWield",
  "ImmersEstate",
  "Resume",
];

const SEASON_CYCLE = ["auto", "dawn", "day", "dusk"];
const SEASON_LABELS = {
  auto: "Light · Auto",
  dawn: "Dawn",
  day: "Day",
  dusk: "Dusk",
};

function nowTimeLabel() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function hasUnmanagedModalOpen() {
  return Boolean(
    document.querySelector(
      '[role="dialog"][aria-modal="true"]:not(.ae-cmd-dialog):not(.ae-case-study-dialog):not(.ae-voice-dialog)',
    ),
  );
}

function inferClipIdForResult(result) {
  const intent = result?.intent;
  const act = result?.uiAction;
  if (!intent) return null;
  if (intent === "experience" && act?.companyId) return `exp-${act.companyId}`;
  if (intent === "project" && act?.titles?.[0]) return projectCheckpointId(act.titles[0]);
  if (intent === "home") return "hero";
  if (intent === "about") return "about";
  if (intent === "skills") return "skills";
  if (intent === "resume") return "resume";
  if (intent === "contact") return "contact";
  if (intent === "experience_all") return "experience";
  if (intent === "projects_all") return "projects";
  return null;
}

// eslint-disable-next-line react-refresh/only-export-components -- Pure deterministic responsive layout helper exported for unit tests
export function shouldDefaultCollapseChat(
  width = typeof window !== "undefined" ? window.innerWidth : 1280,
) {
  return typeof width === "number" && Number.isFinite(width) && width < 1024;
}

export default function AlterEgoApp({ onSwitchToClassic }) {
  const rootRef = useRef(null);
  const [activeView, setActiveView] = useState("hero");
  const [spotlight, setSpotlight] = useState(null);
  const [highlightedCheckpointId, setHighlightedCheckpointId] = useState(null);
  const [openCaseStudy, setOpenCaseStudy] = useState(null);
  const [aiState, setAiState] = useState("idle");
  const [muted, setMuted] = useState(true);
  const [chatCollapsed, setChatCollapsed] = useState(() =>
    shouldDefaultCollapseChat(),
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [handsFree, setHandsFree] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [brainOpen, setBrainOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [voiceStudioOpen, setVoiceStudioOpen] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get("record") === "1";
    } catch {
      return false;
    }
  });
  const [latestTrace, setLatestTrace] = useState(null);
  const [liveGuideEnabled, setLiveGuideEnabled] = useState(true);
  const [guidedTourActive, setGuidedTourActive] = useState(false);
  const [guidedTourPaused, setGuidedTourPaused] = useState(false);
  const [guidedTourIndex, setGuidedTourIndex] = useState(0);
  const [hasStartedTour, setHasStartedTour] = useState(false);
  const [hasVoiceClips, setHasVoiceClips] = useState(false);
  const [seasonMode, setSeasonMode] = useState("auto");
  const [prefersReduced, setPrefersReduced] = useState(false);
  const [attentionPulse, setAttentionPulse] = useState(0);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== "undefined" ? window.innerWidth || 1280 : 1280,
    h: typeof window !== "undefined" ? window.innerHeight || 800 : 800,
  }));
  const [travelVector, setTravelVector] = useState({ dx: 0, dy: 0, seq: 0 });
  const prevViewportWidthRef = useRef(
    typeof window !== "undefined" ? window.innerWidth || 1280 : 1280,
  );
  const prevNormPosRef = useRef(null);
  const [activeCheckpointTitle, setActiveCheckpointTitle] = useState("Overview");
  const resolvedDefaultBustUrl = useMemo(() => {
    try {
      const param = new URLSearchParams(window.location.search).get("bust");
      if (param && param.trim()) return undefined; // let JarvisHeadCanvas sanitize ?bust=
    } catch {
      // Ignore URL parsing errors
    }
    return DEFAULT_BUST_URL;
  }, []);
  const [callout, setCallout] = useState({
    visible: false,
    text: "",
    eyebrow: "Rahman",
    actionLabel: "",
    actionTarget: null,
  });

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
      text: "Hey, I'm Rahman. Click around the site and I'll give you the quick version, or hit the 60s tour.",
      time: nowTimeLabel(),
      suggestions: ["Take a 60s tour", "Blovo Animal Health", "Selected AI work"],
    },
  ]);

  const visemeController = useMemo(() => new VisemeController(), []);
  const stopSpeechRef = useRef(null);
  const recognizerRef = useRef(null);
  const tourDirectorRef = useRef(null);
  const calloutTimerRef = useRef(null);
  const tourAdvanceTimerRef = useRef(null);
  const handsFreeRearmTimerRef = useRef(null);

  const handsFreeRef = useRef(handsFree);
  const guidedTourActiveRef = useRef(guidedTourActive);
  const guidedTourPausedRef = useRef(guidedTourPaused);
  const guidedTourIndexRef = useRef(0);
  const mutedRef = useRef(muted);
  const geminiKeyRef = useRef(geminiKey);
  const liveGuideEnabledRef = useRef(liveGuideEnabled);
  const sendMessageRef = useRef(null);
  const turnSeqRef = useRef(0);
  const chatInFlightRef = useRef(false);

  const sttSupported = useMemo(() => isSpeechRecognitionSupported(), []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPrefersReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    let resizeTimer = null;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const w = window.innerWidth || 1280;
        const h = window.innerHeight || 800;
        if (prevViewportWidthRef.current >= 1024 && w < 1024) {
          setChatCollapsed(true);
        }
        prevViewportWidthRef.current = w;
        setViewport({ w, h });
      }, 90);
    };
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const refreshVoiceClipAvailability = useCallback(async () => {
    try {
      const [manifest, localIds] = await Promise.all([
        loadStaticVoiceManifest(),
        listLocalVoiceClipIds(),
      ]);
      const staticCount =
        manifest && typeof manifest === "object" ? Object.keys(manifest).length : 0;
      const localCount = Array.isArray(localIds) ? localIds.length : 0;
      setHasVoiceClips(staticCount + localCount > 0);
    } catch {
      setHasVoiceClips(false);
    }
  }, []);

  useEffect(() => {
    refreshVoiceClipAvailability();
  }, [refreshVoiceClipAvailability]);

  useEffect(() => {
    handsFreeRef.current = handsFree;
  }, [handsFree]);

  useEffect(() => {
    guidedTourActiveRef.current = guidedTourActive;
  }, [guidedTourActive]);

  useEffect(() => {
    guidedTourPausedRef.current = guidedTourPaused;
  }, [guidedTourPaused]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    geminiKeyRef.current = geminiKey;
  }, [geminiKey]);

  useEffect(() => {
    liveGuideEnabledRef.current = liveGuideEnabled;
  }, [liveGuideEnabled]);

  const triggerCommandPalette = useCallback(
    (forceOpen = false) => {
      // Ignore when an unmanaged modal dialog (e.g. ExperienceDetailModal) is active
      if (hasUnmanagedModalOpen()) {
        return;
      }
      const next = forceOpen ? true : !commandOpen;
      if (next) {
        setMobileMenuOpen(false);
        if (openCaseStudy) {
          setOpenCaseStudy(null);
        }
      }
      setCommandOpen(next);
    },
    [commandOpen, openCaseStudy],
  );

  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if (e.isComposing || e.nativeEvent?.isComposing || e.keyCode === 229) {
        return;
      }

      if (
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === "k"
      ) {
        if (hasUnmanagedModalOpen()) {
          return;
        }
        e.preventDefault();
        triggerCommandPalette(false);
        return;
      }

      if (e.key === "Escape") {
        if (openCaseStudy) {
          setOpenCaseStudy(null);
          return;
        }
        if (voiceStudioOpen) {
          setVoiceStudioOpen(false);
          return;
        }
        if (commandOpen) {
          setCommandOpen(false);
          return;
        }
        if (hasUnmanagedModalOpen()) {
          return;
        }
        if (brainOpen) {
          setBrainOpen(false);
          return;
        }
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (mobileMenuOpen) {
          setMobileMenuOpen(false);
        }
      }
    };

    document.addEventListener("keydown", handleGlobalKeyDown);
    return () => document.removeEventListener("keydown", handleGlobalKeyDown);
  }, [
    openCaseStudy,
    voiceStudioOpen,
    commandOpen,
    brainOpen,
    settingsOpen,
    mobileMenuOpen,
    triggerCommandPalette,
  ]);

  const clearTimers = useCallback(() => {
    if (calloutTimerRef.current) {
      clearTimeout(calloutTimerRef.current);
      calloutTimerRef.current = null;
    }
    if (tourAdvanceTimerRef.current) {
      clearTimeout(tourAdvanceTimerRef.current);
      tourAdvanceTimerRef.current = null;
    }
    if (handsFreeRearmTimerRef.current) {
      clearTimeout(handsFreeRearmTimerRef.current);
      handsFreeRearmTimerRef.current = null;
    }
  }, []);

  const showCallout = useCallback(
    ({ text, eyebrow, actionLabel = "", actionTarget = null, persistMs = 6000 }) => {
      if (calloutTimerRef.current) {
        clearTimeout(calloutTimerRef.current);
        calloutTimerRef.current = null;
      }
      setCallout({
        visible: true,
        text,
        eyebrow: eyebrow || "Rahman",
        actionLabel,
        actionTarget,
      });
      if (persistMs > 0) {
        calloutTimerRef.current = setTimeout(() => {
          setCallout((prev) => ({ ...prev, visible: false }));
        }, persistMs);
      }
    },
    [],
  );

  const stopGuidedTour = useCallback(() => {
    if (tourAdvanceTimerRef.current) {
      clearTimeout(tourAdvanceTimerRef.current);
      tourAdvanceTimerRef.current = null;
    }
    if (guidedTourActiveRef.current) {
      guidedTourActiveRef.current = false;
      guidedTourPausedRef.current = false;
      setGuidedTourActive(false);
      setGuidedTourPaused(false);
      setCallout((prev) => ({ ...prev, visible: false }));
    }
  }, []);

  const startMicRecognition = useCallback(() => {
    if (!sttSupported) return;
    stopSpeechRef.current?.();
    stopGuidedTour();

    const rec = createSpeechRecognizer({
      onInterim: (partial) => setInterimTranscript(partial),
      onResult: (finalText) => {
        setInterimTranscript("");
        setIsListening(false);
        sendMessageRef.current?.(finalText);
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
  }, [stopGuidedTour, sttSupported]);

  const speakAndDisplay = useCallback(
    ({ text, clipId = null, eyebrow, actionLabel = "", actionTarget = null, onSpeechFinished }) => {
      stopSpeechRef.current?.();
      try {
        recognizerRef.current?.abort();
        setIsListening(false);
      } catch {
        // Ignore mic abort errors
      }

      showCallout({
        text,
        eyebrow,
        actionLabel,
        actionTarget,
        persistMs: 0, // stays open while speaking, then auto-dismisses after speech ends
      });

      stopSpeechRef.current = speakWithVisemes({
        text,
        clipId,
        visemeController,
        muted: mutedRef.current,
        onStart: () => setAiState("speaking"),
        onDone: () => {
          setAiState("idle");
          if (!guidedTourActiveRef.current) {
            calloutTimerRef.current = setTimeout(() => {
              setCallout((prev) => ({ ...prev, visible: false }));
            }, 5600);
          }
          onSpeechFinished?.();
          if (handsFreeRef.current && !guidedTourActiveRef.current) {
            handsFreeRearmTimerRef.current = setTimeout(() => {
              if (handsFreeRef.current) startMicRecognition();
            }, 420);
          }
        },
      });
    },
    [showCallout, startMicRecognition, visemeController],
  );

  // Initialize ViewportCheckpointObserver for live viewport awareness
  useEffect(() => {
    const director = new ViewportCheckpointObserver({
      dwellMs: 1500,
      onActiveChange: (snap) => {
        if (snap?.activeCheckpoint?.title) {
          setActiveCheckpointTitle(snap.activeCheckpoint.title);
        }
      },
      onDwellCheckpoint: async (cp, snapshot) => {
        if (guidedTourActiveRef.current || chatInFlightRef.current) return;
        const turnId = ++turnSeqRef.current;
        const narrated = await narrateCheckpoint(cp, {
          geminiKey: geminiKeyRef.current,
          viewportContext: snapshot,
        });
        if (
          turnSeqRef.current !== turnId ||
          guidedTourActiveRef.current ||
          chatInFlightRef.current ||
          !liveGuideEnabledRef.current
        ) {
          return;
        }
        if (narrated?.trace) {
          setLatestTrace(narrated.trace);
        }
        if (!narrated?.reply) return;

        setHighlightedCheckpointId(cp.id);
        setMessages((prev) => [
          ...prev,
          {
            id: `cp-${Date.now()}`,
            role: "assistant",
            text: narrated.reply,
            toolCall: { name: "checkpoint", label: cp.title },
            time: nowTimeLabel(),
          },
        ]);

        speakAndDisplay({
          text: narrated.reply,
          clipId: cp.id,
          eyebrow: cp.title,
          actionLabel: cp.kind === "project" ? "Open case study" : "",
          actionTarget:
            cp.kind === "project"
              ? projects.find((p) => p.title === cp.entityId) || null
              : null,
        });
      },
    });

    tourDirectorRef.current = director;
    director.setEnabled(liveGuideEnabledRef.current);
    if (rootRef.current) {
      director.observe(rootRef.current);
    }

    return () => {
      director.disconnect();
      clearTimers();
      stopSpeechRef.current?.();
      try {
        recognizerRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [clearTimers, speakAndDisplay]);

  useEffect(
    () => () => {
      turnSeqRef.current += 1;
      chatInFlightRef.current = false;
    },
    [],
  );

  useEffect(() => {
    tourDirectorRef.current?.setEnabled(liveGuideEnabled);
  }, [liveGuideEnabled]);

  useEffect(() => {
    // Re-scan checkpoint DOM targets whenever activeView or spotlight changes
    const timer = setTimeout(() => {
      tourDirectorRef.current?.refreshTargets();
      if (activeView === "hero") {
        tourDirectorRef.current?.setExplicitActive("hero");
      } else if (activeView !== "spotlight") {
        tourDirectorRef.current?.setExplicitActive(`section-${activeView}`);
      }
    }, 140);
    return () => clearTimeout(timer);
  }, [activeView, spotlight]);

  useEffect(() => {
    if (!openCaseStudy) return;
    const cp = getCheckpointForProject(openCaseStudy);
    if (cp) {
      tourDirectorRef.current?.setExplicitActive(cp.id);
      tourDirectorRef.current?.markVisited(cp.id);
    }
  }, [openCaseStudy]);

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
      setMobileMenuOpen(false);
      setSpotlight(null);
      setHighlightedCheckpointId(null);
      setActiveView("hero");
      return;
    }
    if (action.view === "spotlight") {
      setMobileMenuOpen(false);
      setSpotlight(action);
      setHighlightedCheckpointId(action.highlightCheckpointId || null);
      setActiveView("spotlight");
      if (action.openCaseStudyTitle) {
        const found = projects.find((p) => p.title === action.openCaseStudyTitle);
        if (found) setOpenCaseStudy(found);
      }
      return;
    }
    if (action.view) {
      setMobileMenuOpen(false);
      setSpotlight(null);
      setHighlightedCheckpointId(action.highlightCheckpointId || null);
      setActiveView(action.view);
      return;
    }
    if (action.highlightCheckpointId) {
      setHighlightedCheckpointId(action.highlightCheckpointId);
    }
  }, []);

  const runTourStep = useCallback(
    (index) => {
      if (!guidedTourActiveRef.current || index >= GUIDED_TOUR_STOPS.length) {
        stopGuidedTour();
        return;
      }

      guidedTourIndexRef.current = index;
      setGuidedTourIndex(index);
      const stop = GUIDED_TOUR_STOPS[index];
      const cp = getCheckpointById(stop.checkpointId);
      if (!cp) {
        stopGuidedTour();
        return;
      }

      tourDirectorRef.current?.markVisited(cp.id);
      tourDirectorRef.current?.setExplicitActive(cp.id);

      if (stop.view === "spotlight") {
        handleUiAction({
          view: "spotlight",
          spotlightType: "projects",
          titles: stop.spotlightTitles,
          highlightCheckpointId: stop.spotlightCheckpointId,
        });
      } else {
        handleUiAction({
          view: stop.view,
          highlightCheckpointId: stop.spotlightCheckpointId,
        });
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `tour-${Date.now()}-${index}`,
          role: "assistant",
          text: cp.narration,
          toolCall: {
            name: "guided_tour",
            label: `Tour ${index + 1}/${GUIDED_TOUR_STOPS.length} · ${cp.title}`,
          },
          time: nowTimeLabel(),
        },
      ]);

      speakAndDisplay({
        text: cp.narration,
        clipId: cp.id,
        eyebrow: `Guided Tour · ${index + 1}/${GUIDED_TOUR_STOPS.length} · ${cp.title}`,
        actionLabel: cp.kind === "project" ? "Open case study" : "",
        actionTarget:
          cp.kind === "project"
            ? projects.find((p) => p.title === cp.entityId) || null
            : null,
        onSpeechFinished: () => {
          if (!guidedTourActiveRef.current || guidedTourPausedRef.current) return;
          tourAdvanceTimerRef.current = setTimeout(() => {
            if (guidedTourActiveRef.current && !guidedTourPausedRef.current) {
              runTourStep(index + 1);
            }
          }, 3800);
        },
      });
    },
    [handleUiAction, speakAndDisplay, stopGuidedTour],
  );

  const startGuidedTour = useCallback(() => {
    setMobileMenuOpen(false);
    setHasStartedTour(true);
    turnSeqRef.current += 1;
    chatInFlightRef.current = false;
    clearTimers();
    guidedTourActiveRef.current = true;
    guidedTourPausedRef.current = false;
    setGuidedTourActive(true);
    setGuidedTourPaused(false);
    runTourStep(0);
  }, [clearTimers, runTourStep]);

  const commandItems = useMemo(
    () => [
      {
        id: "action-tour",
        group: "Actions",
        label: "Start 60s Guided Tour",
        subtitle: "Narrated walkthrough across roles, projects, and resume",
        keywords: ["tour", "guided", "60s", "walkthrough"],
        badge: "Tour",
        action: { type: "tour" },
      },
      {
        id: "action-brain",
        group: "Actions",
        label: "Inspect AI Brain",
        subtitle: "Open glass-box RAG retrieval & tool-call telemetry",
        keywords: ["brain", "rag", "bm25", "trace", "inspector", "ai"],
        badge: "Telemetry",
        action: { type: "brain" },
      },
      {
        id: "action-voice-studio",
        group: "Actions",
        label: "Record My Voice",
        subtitle: "Record real voice clips for checkpoints and export manifest",
        keywords: ["voice", "record", "audio", "mic", "studio", "dub"],
        badge: "Audio",
        action: { type: "voice_studio" },
      },
      {
        id: "action-classic",
        group: "Actions",
        label: "Switch to Classic View",
        subtitle: "Return to the editorial scroll portfolio",
        keywords: ["classic", "scroll", "mode"],
        badge: "Mode",
        action: { type: "classic" },
      },
      ...NAV_ITEMS.map((item) => ({
        id: `view-${item.id}`,
        group: "Views",
        label: item.label,
        subtitle: `Jump to ${item.label} section`,
        keywords: [item.id, item.label, "section", "navigate"],
        badge: "Section",
        action: { type: "view", view: item.id },
      })),
      ...experience.map((role) => ({
        id: `exp-${role.id}`,
        group: "Experience",
        label: role.company,
        subtitle: `${role.role} · ${role.stints[0]?.period || ""} · ${role.location}`,
        keywords: [
          role.company,
          role.role,
          role.project || "",
          role.location,
          ...(role.stack || []),
        ],
        badge: "Role",
        action: { type: "experience", role },
      })),
      ...projects.map((proj) => ({
        id: projectCheckpointId(proj.title),
        group: "Projects",
        label: proj.title,
        subtitle: `${proj.year} · ${proj.status} · ${(proj.tech || []).slice(0, 3).join(", ")}`,
        keywords: [
          proj.title,
          proj.status,
          String(proj.year),
          ...(proj.tech || []),
          proj.description,
        ],
        badge: "Case study",
        action: { type: "project", project: proj },
      })),
      ...SEASON_CYCLE.map((mode) => ({
        id: `light-${mode}`,
        group: "Lighting",
        label: mode === "auto" ? "Light · Auto" : `Light · ${SEASON_LABELS[mode]}`,
        subtitle: "Switch Uyuni ASCII sky & 3D bust rim lighting",
        keywords: ["light", "uyuni", "sky", "theme", mode, SEASON_LABELS[mode]],
        badge: "Uyuni",
        action: { type: "light", mode },
      })),
    ],
    [],
  );

  const handleCommandSelect = useCallback(
    (item) => {
      setCommandOpen(false);
      setMobileMenuOpen(false);
      const act = item?.action;
      if (!act) return;

      if (act.type === "tour") {
        startGuidedTour();
        return;
      }
      if (act.type === "brain") {
        setSettingsOpen(false);
        setBrainOpen(true);
        return;
      }
      if (act.type === "voice_studio") {
        stopGuidedTour();
        setSettingsOpen(false);
        setVoiceStudioOpen(true);
        return;
      }
      if (act.type === "classic") {
        stopGuidedTour();
        onSwitchToClassic();
        return;
      }
      if (act.type === "view") {
        stopGuidedTour();
        handleUiAction({ view: act.view });
        return;
      }
      if (act.type === "project") {
        stopGuidedTour();
        handleUiAction({
          view: "spotlight",
          spotlightType: "projects",
          titles: [act.project.title],
          highlightCheckpointId: projectCheckpointId(act.project.title),
          openCaseStudyTitle: act.project.title,
        });
        return;
      }
      if (act.type === "experience") {
        stopGuidedTour();
        handleUiAction({
          view: "spotlight",
          spotlightType: "experience",
          companyId: act.role.id,
          highlightCheckpointId: `exp-${act.role.id}`,
        });
        return;
      }
      if (act.type === "light") {
        setSeasonMode(act.mode);
      }
    },
    [handleUiAction, onSwitchToClassic, startGuidedTour, stopGuidedTour],
  );

  const togglePauseTour = useCallback(() => {
    if (!guidedTourActiveRef.current) return;
    if (guidedTourPausedRef.current) {
      guidedTourPausedRef.current = false;
      setGuidedTourPaused(false);
      // Wait 1.6s or advance to next stop if current speech finished
      if (aiState !== "speaking") {
        tourAdvanceTimerRef.current = setTimeout(() => {
          if (guidedTourActiveRef.current && !guidedTourPausedRef.current) {
            runTourStep(guidedTourIndexRef.current + 1);
          }
        }, 1600);
      }
    } else {
      guidedTourPausedRef.current = true;
      setGuidedTourPaused(true);
      if (tourAdvanceTimerRef.current) {
        clearTimeout(tourAdvanceTimerRef.current);
        tourAdvanceTimerRef.current = null;
      }
    }
  }, [aiState, runTourStep]);

  const stepGuidedTour = useCallback(
    (delta) => {
      if (!guidedTourActiveRef.current) return;
      if (tourAdvanceTimerRef.current) {
        clearTimeout(tourAdvanceTimerRef.current);
        tourAdvanceTimerRef.current = null;
      }
      const next = Math.max(
        0,
        Math.min(GUIDED_TOUR_STOPS.length - 1, guidedTourIndexRef.current + delta),
      );
      runTourStep(next);
    },
    [runTourStep],
  );

  const handleSendMessage = useCallback(
    async (rawText) => {
      const text = String(rawText || "").trim();
      if (!text) return;

      if (/\bstop tour\b/i.test(text)) {
        turnSeqRef.current += 1;
        chatInFlightRef.current = false;
        stopGuidedTour();
        stopSpeechRef.current?.();
        setAiState("idle");
        setMessages((prev) => [
          ...prev,
          { id: `u-${Date.now()}`, role: "user", text, time: nowTimeLabel() },
          {
            id: `a-${Date.now() + 1}`,
            role: "assistant",
            text: "Paused the tour. Explore on your own or ask me anything.",
            time: nowTimeLabel(),
          },
        ]);
        return;
      }

      stopGuidedTour();
      stopSpeechRef.current?.();

      const turnId = ++turnSeqRef.current;
      chatInFlightRef.current = true;

      const userMsg = {
        id: `u-${Date.now()}`,
        role: "user",
        text,
        time: nowTimeLabel(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setAiState("thinking");

      if (calloutTimerRef.current) {
        clearTimeout(calloutTimerRef.current);
        calloutTimerRef.current = null;
      }

      const viewportContext = tourDirectorRef.current?.getSnapshot() || {};
      let result;
      try {
        result = await askAlterEgo(text, {
          geminiKey: geminiKeyRef.current,
          viewportContext,
          onToken: (partial) => {
            if (turnSeqRef.current !== turnId || !partial) return;
            if (calloutTimerRef.current) {
              clearTimeout(calloutTimerRef.current);
              calloutTimerRef.current = null;
            }
            setCallout({
              visible: true,
              text: partial,
              eyebrow: activeCheckpointTitle || "Rahman",
              actionLabel: "",
              actionTarget: null,
            });
          },
        });
      } catch {
        if (turnSeqRef.current === turnId) {
          setAiState("idle");
        }
        return;
      } finally {
        if (turnSeqRef.current === turnId) {
          chatInFlightRef.current = false;
        }
      }

      if (turnSeqRef.current !== turnId || !result) return;

      if (result.trace) {
        setLatestTrace(result.trace);
      }

      if (result.uiAction?.startTour) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now() + 1}`,
            role: "assistant",
            text: result.reply,
            toolCall: result.toolCall,
            suggestions: result.suggestions,
            time: nowTimeLabel(),
          },
        ]);
        startGuidedTour();
        return;
      }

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
        if (result.uiAction.highlightCheckpointId) {
          tourDirectorRef.current?.markVisited(result.uiAction.highlightCheckpointId);
        }
        if (result.uiAction.companyId) {
          tourDirectorRef.current?.markVisited(`exp-${result.uiAction.companyId}`);
        }
        if (result.uiAction.titles?.[0]) {
          tourDirectorRef.current?.markVisited(
            projectCheckpointId(result.uiAction.titles[0]),
          );
        }
        if (result.uiAction.view && result.uiAction.view !== "spotlight") {
          tourDirectorRef.current?.markVisited(`section-${result.uiAction.view}`);
          const navLabel = NAV_ITEMS.find((n) => n.id === result.uiAction.view)?.label;
          if (navLabel) setActiveCheckpointTitle(navLabel);
        }
        handleUiAction(result.uiAction);
      }

      const calloutLabel =
        result.toolCall?.label ||
        (result.intent === "about" ? "About Rahman" : activeCheckpointTitle);
      speakAndDisplay({
        text: result.reply,
        clipId: inferClipIdForResult(result),
        eyebrow: calloutLabel,
      });
    },
    [
      activeCheckpointTitle,
      handleUiAction,
      speakAndDisplay,
      startGuidedTour,
      stopGuidedTour,
    ],
  );

  useEffect(() => {
    sendMessageRef.current = handleSendMessage;
  }, [handleSendMessage]);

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

    startMicRecognition();
  }, [isListening, startMicRecognition, sttSupported]);

  const handleToggleHandsFree = useCallback(() => {
    if (!sttSupported) return;
    setHandsFree((prev) => {
      const next = !prev;
      if (next) {
        startMicRecognition();
      } else {
        try {
          recognizerRef.current?.abort();
        } catch {
          // Ignore abort errors
        }
        setIsListening(false);
      }
      return next;
    });
  }, [startMicRecognition, sttSupported]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (!next && !hasVoiceClips) {
        showCallout({
          eyebrow: "Voice Studio",
          text: "No voice clips recorded yet. Open Voice Studio to dub your real voice in ~90 seconds.",
          actionLabel: "Open Voice Studio",
          actionTarget: "__voice_studio__",
          persistMs: 8000,
        });
      }
      return next;
    });
  }, [hasVoiceClips, showCallout]);

  const docked = activeView !== "hero";
  const isDesktop = viewport.w >= 1024;
  const stageLayout = useMemo(
    () => getZoneStageLayout(activeView, viewport.w, viewport.h),
    [activeView, viewport.w, viewport.h],
  );
  const zonePose = useMemo(() => getZoneBustPose(activeView), [activeView]);
  const cameraPan = useMemo(() => getZoneCameraPan(activeView), [activeView]);

  useEffect(() => {
    const prev = prevNormPosRef.current;
    if (!prev) {
      prevNormPosRef.current = { x: stageLayout.cxNorm, y: stageLayout.cyNorm };
      return;
    }
    const dx = stageLayout.cxNorm - prev.x;
    const dy = stageLayout.cyNorm - prev.y;
    if (Math.hypot(dx, dy) > 0.015) {
      setTravelVector((cur) => ({ dx, dy, seq: cur.seq + 1 }));
    }
    prevNormPosRef.current = { x: stageLayout.cxNorm, y: stageLayout.cyNorm };
  }, [stageLayout.cxNorm, stageLayout.cyNorm]);

  const desktopCalloutStyle = useMemo(() => {
    if (!isDesktop) return undefined;
    const a = stageLayout.calloutAnchor;
    if (a.centered) {
      const w = Math.min(360, viewport.w - 32);
      return {
        position: "fixed",
        left: `${Math.max(16, Math.round(a.left - w / 2))}px`,
        right: "auto",
        top: "auto",
        bottom: `${a.bottom}px`,
        width: `${w}px`,
        margin: 0,
        zIndex: 42,
      };
    }
    return {
      position: "fixed",
      left: `${a.left}px`,
      right: "auto",
      ...(a.top != null ? { top: `${a.top}px`, bottom: "auto" } : { bottom: `${a.bottom}px`, top: "auto" }),
      width: "236px",
      margin: 0,
      zIndex: 42,
    };
  }, [isDesktop, stageLayout.calloutAnchor, viewport.w]);

  const handleCalloutAction = useMemo(() => {
    if (!callout.actionTarget) return undefined;
    if (callout.actionTarget === "__voice_studio__") {
      return () => {
        setCallout((prev) => ({ ...prev, visible: false }));
        setVoiceStudioOpen(true);
      };
    }
    return () => setOpenCaseStudy(callout.actionTarget);
  }, [callout.actionTarget]);

  const cycleSeason = () => {
    setSeasonMode((prev) => {
      const idx = SEASON_CYCLE.indexOf(prev);
      return SEASON_CYCLE[(idx + 1) % SEASON_CYCLE.length];
    });
  };

  return (
    <div ref={rootRef} className={`ae-root ${!docked ? "ae-root--hero" : ""}`}>
      {/* Live GPU-accelerated seasonal ASCII art lakeside background with world-camera parallax */}
      <AsciiLakesideScene
        reduced={prefersReduced}
        season={seasonMode}
        cameraPan={cameraPan}
      />

      {/* Editorial Top Bar */}
      <header className="ae-topbar">
        <button
          type="button"
          onClick={() => {
            stopGuidedTour();
            handleUiAction({ view: "hero" });
          }}
          className="ae-brand"
        >
          <span className={`ae-status-dot ae-status-dot--${aiState}`} />
          <span className="font-serif text-xl tracking-tight text-stone-100">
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
                onClick={() => {
                  stopGuidedTour();
                  tourDirectorRef.current?.markVisited(`section-${item.id}`);
                  tourDirectorRef.current?.setExplicitActive(
                    item.id === "hero" ? "hero" : `section-${item.id}`,
                  );
                  setActiveCheckpointTitle(item.label);
                  handleUiAction({ view: item.id });
                }}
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => triggerCommandPalette(true)}
            className="ae-cmd-trigger"
            aria-label="Open command palette"
            title="Search & jump (⌘K)"
          >
            <FiSearch size={12} />
            <kbd className="ae-cmd-kbd">⌘K</kbd>
          </button>

          {guidedTourActive ? (
            <div className="ae-tour-controls" role="group" aria-label="Guided tour controls">
              <span className="ae-tour-step">
                Tour {guidedTourIndex + 1}/{GUIDED_TOUR_STOPS.length}
              </span>
              <button
                type="button"
                onClick={() => stepGuidedTour(-1)}
                disabled={guidedTourIndex === 0}
                className="ae-tour-btn"
                title="Previous stop"
                aria-label="Previous stop"
              >
                <FiChevronLeft size={13} />
              </button>
              <button
                type="button"
                onClick={togglePauseTour}
                className="ae-tour-btn"
                title={guidedTourPaused ? "Resume tour" : "Pause tour"}
                aria-label={guidedTourPaused ? "Resume tour" : "Pause tour"}
              >
                {guidedTourPaused ? <FiPlay size={11} /> : <FiPause size={11} />}
              </button>
              <button
                type="button"
                onClick={() => stepGuidedTour(1)}
                disabled={guidedTourIndex >= GUIDED_TOUR_STOPS.length - 1}
                className="ae-tour-btn"
                title="Next stop"
                aria-label="Next stop"
              >
                <FiChevronRight size={13} />
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSpeechRef.current?.();
                  setAiState("idle");
                  stopGuidedTour();
                }}
                className="ae-tour-btn ae-tour-btn--stop"
                title="Stop tour"
                aria-label="Stop tour"
              >
                <FiSquare size={10} />
              </button>
              {hasVoiceClips && muted && (
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="ae-tour-unmute-chip"
                  title="Unmute recorded voice narration"
                >
                  Unmute
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setLiveGuideEnabled((v) => !v)}
              className={`ae-guide-pill ${
                liveGuideEnabled ? "ae-guide-pill--on" : ""
              }`}
              title="Toggle live viewport narration as you scroll"
            >
              <FiCompass size={12} />
              <span className="hidden sm:inline">
                {liveGuideEnabled ? `Guide · ${activeCheckpointTitle}` : "Guide Off"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={cycleSeason}
            className="ae-season-pill hidden md:inline-flex"
            title="Cycle Uyuni ASCII light (Auto, Dawn, Day, Dusk)"
          >
            {SEASON_LABELS[seasonMode]}
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              stopGuidedTour();
              onSwitchToClassic();
            }}
            className="ae-btn-secondary hidden sm:inline-flex"
          >
            Classic
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="ae-mobile-menu-btn"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="ae-mobile-drawer"
          >
            {mobileMenuOpen ? <FiX size={16} /> : <FiMenu size={16} />}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer (< 900px) */}
      {mobileMenuOpen && (
        <>
          <div
            className="ae-mobile-backdrop"
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
          />
          <nav
            id="ae-mobile-drawer"
            className="ae-mobile-drawer"
            aria-label="Mobile navigation"
          >
            <div className="ae-mobile-drawer-grid">
              {NAV_ITEMS.map((item) => {
                const isActive =
                  activeView === item.id ||
                  (activeView === "spotlight" && item.id === "projects");
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      stopGuidedTour();
                      handleUiAction({ view: item.id });
                      setMobileMenuOpen(false);
                    }}
                    className={`ae-mobile-nav-btn ${
                      isActive ? "ae-mobile-nav-btn--active" : ""
                    }`}
                  >
                    <span>{item.label}</span>
                    {isActive && <span className="ae-status-dot" />}
                  </button>
                );
              })}
            </div>

            <div className="ae-mobile-drawer-divider" />

            <div className="ae-mobile-drawer-actions">
              <button
                type="button"
                onClick={cycleSeason}
                className="ae-mobile-control-btn"
                title="Cycle Uyuni ASCII light (Auto, Dawn, Day, Dusk)"
              >
                <span className="inline-flex items-center gap-2">
                  <FiSun size={13} />
                  <span>Light</span>
                </span>
                <span className="ae-mobile-control-meta">
                  {SEASON_LABELS[seasonMode].replace(/^Light\s*·\s*/, "")}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setLiveGuideEnabled((v) => !v)}
                className={`ae-mobile-control-btn ${
                  liveGuideEnabled ? "ae-mobile-control-btn--active" : ""
                }`}
                aria-pressed={liveGuideEnabled}
              >
                <span className="inline-flex items-center gap-2">
                  <FiCompass size={13} />
                  <span>Live Guide</span>
                </span>
                <span className="ae-mobile-control-meta">
                  {liveGuideEnabled ? "On" : "Off"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setSettingsOpen(false);
                  setBrainOpen((v) => !v);
                }}
                className={`ae-mobile-control-btn ${
                  brainOpen ? "ae-mobile-control-btn--active" : ""
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <FiCpu size={13} />
                  <span>Inspect Brain</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  stopGuidedTour();
                  setSettingsOpen(false);
                  setVoiceStudioOpen(true);
                }}
                className="ae-mobile-control-btn"
              >
                <span className="inline-flex items-center gap-2">
                  <FiMic size={13} />
                  <span>Record Voice</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  stopGuidedTour();
                  onSwitchToClassic();
                }}
                className="ae-mobile-control-btn"
              >
                <span className="inline-flex items-center gap-2">
                  <FiArrowUpRight size={13} />
                  <span>Classic</span>
                </span>
              </button>
            </div>
          </nav>
        </>
      )}

      {/* Optional session-only Gemini BYOK key popover */}
      {settingsOpen && (
        <div
          className="ae-settings-popover"
          role="dialog"
          aria-label="Optional Gemini key"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#e2b878]">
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
          <p className="mt-2 text-xs leading-relaxed text-stone-300">
            Runs locally by default (and via Vercel free tier when deployed).
            Optionally paste a personal Gemini API key for this browser session:
          </p>
          <input
            type="password"
            value={geminiKey}
            onChange={(e) => handleSaveGeminiKey(e.target.value)}
            placeholder="Optional Gemini API key…"
            className="ae-search-input mt-3 !pl-3"
          />
          <div className="mt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                stopGuidedTour();
                setSettingsOpen(false);
                setVoiceStudioOpen(true);
              }}
              className="ae-btn-secondary inline-flex items-center gap-1.5"
            >
              <FiMic size={12} />
              <span>Record My Voice</span>
            </button>
            <div className="flex items-center gap-2">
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
        </div>
      )}

      {/* Persistent Travelling 3D Bust Portal (Desktop GPU-composited arc, single mounted WebGL instance) */}
      <Motion.div
        className={
          isDesktop
            ? `ae-bust-portal ${docked ? "ae-bust-portal--docked" : ""}`
            : docked
              ? "ae-bust-dock-slot"
              : "ae-bust-wrapper"
        }
        style={
          isDesktop
            ? {
                width: `${BASE_STAGE_SIZE}px`,
                height: `${BASE_STAGE_SIZE}px`,
              }
            : undefined
        }
        initial={false}
        animate={
          isDesktop
            ? {
                x: stageLayout.x,
                y: stageLayout.y,
                scale: stageLayout.scale,
              }
            : { x: 0, y: 0, scale: 1 }
        }
        transition={
          prefersReduced || !isDesktop
            ? { duration: 0.14 }
            : {
                type: "spring",
                stiffness: 120,
                damping: 20,
                mass: 0.85,
              }
        }
      >
        {isDesktop && (
          <div
            className={`ae-bust-portal-ring ${
              docked ? "ae-bust-portal-ring--visible" : ""
            }`}
            aria-hidden="true"
          />
        )}

        <JarvisHeadCanvas
          visemeController={visemeController}
          aiState={aiState}
          docked={docked}
          portalMode={isDesktop}
          zonePose={zonePose}
          travelVector={travelVector}
          attentionPulse={attentionPulse}
          lightMode={seasonMode}
          bustUrl={resolvedDefaultBustUrl}
          onUndock={() => {
            stopGuidedTour();
            setActiveCheckpointTitle("Overview");
            handleUiAction({ view: "hero" });
          }}
        />
      </Motion.div>

      {/* Crisp Unscaled Docked Medallion Badge (Desktop Portal Mode) */}
      <AnimatePresence>
        {isDesktop && docked && (
          <Motion.button
            key="desktop-dock-badge"
            type="button"
            initial={{ opacity: 0, y: 6 }}
            animate={{
              opacity: 1,
              y: 0,
              left: stageLayout.cx,
              top: stageLayout.cy + (BASE_STAGE_SIZE / 2) * stageLayout.scale - 6,
            }}
            exit={{ opacity: 0, y: 4 }}
            transition={
              prefersReduced
                ? { duration: 0.12 }
                : { type: "spring", stiffness: 120, damping: 20, mass: 0.85 }
            }
            onClick={() => {
              stopGuidedTour();
              setActiveCheckpointTitle("Overview");
              handleUiAction({ view: "hero" });
            }}
            className="ae-dock-badge ae-dock-badge--portal"
            aria-label="Return to overview"
            title="Return to overview"
          >
            <span className={`ae-status-dot ae-status-dot--${aiState}`} />
            <span>
              {aiState === "speaking"
                ? "Speaking"
                : aiState === "listening"
                  ? "Listening"
                  : "← Home"}
            </span>
          </Motion.button>
        )}
      </AnimatePresence>

      {/* Zone-Anchored Speech Callout Cloud */}
      <SpeechCalloutCloud
        visible={callout.visible}
        text={callout.text}
        eyebrow={callout.eyebrow}
        docked={docked}
        isSpeaking={aiState === "speaking"}
        actionLabel={callout.actionLabel}
        onAction={handleCalloutAction}
        onDismiss={() => setCallout((prev) => ({ ...prev, visible: false }))}
        style={desktopCalloutStyle}
        tailPosition={isDesktop ? stageLayout.calloutAnchor.tail : "bottom"}
      />

      {/* Main Stage */}
      <main
        className={`ae-main ${
          docked
            ? `ae-main--stage ${activeView === "contact" ? "ae-main--stage--contact" : ""}`
            : "ae-main--hero"
        }`}
      >
        {!docked && (
          <Motion.div
            data-checkpoint="hero"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="ae-hero-intro"
          >
            <p className="ae-section-kicker whitespace-nowrap">
              San Francisco · Software &amp; AI
            </p>
            <h1 className="mt-3 font-serif text-4xl leading-[1.03] text-stone-50 sm:text-5xl lg:text-[3.5rem]">
              Abdul Rahman
              <br />
              <span className="italic text-[#e2b878]">Hussain Siddique</span>
            </h1>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-stone-300">
              Full stack and AI systems engineer. Spin my 3D alter-ego, jump
              into any section, or ask me directly by voice or text.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 xl:justify-start">
              <button
                type="button"
                onClick={startGuidedTour}
                className={`ae-btn-primary ae-tour-cta ${
                  !hasStartedTour ? "ae-tour-cta--pulse" : ""
                } inline-flex items-center gap-1.5`}
              >
                <span className="ae-tour-cta-sheen" aria-hidden="true" />
                <FiPlay size={12} className="ae-tour-cta-icon" />
                <span>60s Guided Tour</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopGuidedTour();
                  handleUiAction({ view: "projects" });
                }}
                className="ae-btn-secondary inline-flex items-center gap-1"
              >
                Explore work <FiArrowUpRight size={13} />
              </button>
              <button
                type="button"
                onClick={() => {
                  stopGuidedTour();
                  handleUiAction({ view: "resume" });
                }}
                className="ae-btn-secondary"
              >
                Resume
              </button>
            </div>
            <div className="mt-4 flex justify-center xl:justify-start">
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  setBrainOpen(true);
                }}
                className="ae-wasm-pill"
                title="Open glass-box Rust/WASM BM25 retrieval telemetry"
              >
                <span className="ae-wasm-dot" aria-hidden="true" />
                <FiCpu size={11} />
                <span>
                  Rust/WASM BM25 ·{" "}
                  {latestTrace?.retrievalUs != null
                    ? `${latestTrace.retrievalUs}µs`
                    : "Live Engine"}
                </span>
              </button>
            </div>
          </Motion.div>
        )}

        {/* Editorial Dynamic Stage */}
        <DynamicStage
          activeView={activeView}
          spotlight={spotlight}
          highlightedCheckpointId={highlightedCheckpointId}
          prefersReduced={prefersReduced}
          onFocusImpulse={() => setAttentionPulse((n) => n + 1)}
          onNavigate={(view) => {
            stopGuidedTour();
            handleUiAction({ view });
          }}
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
        handsFree={handsFree}
        onToggleHandsFree={handleToggleHandsFree}
        interimTranscript={interimTranscript}
        onToggleMic={handleToggleMic}
        onSendMessage={handleSendMessage}
        quickPrompts={QUICK_PROMPTS}
        collapsed={chatCollapsed}
        onToggleCollapse={() => setChatCollapsed((v) => !v)}
        onToggleSettings={() => {
          const next = !settingsOpen;
          setSettingsOpen(next);
          setMobileMenuOpen(false);
          if (next) setBrainOpen(false);
        }}
        brainOpen={brainOpen}
        onToggleBrain={() => {
          const next = !brainOpen;
          setBrainOpen(next);
          setMobileMenuOpen(false);
          if (next) setSettingsOpen(false);
        }}
      />

      <BrainInspectorDrawer
        open={brainOpen}
        trace={latestTrace}
        onClose={() => setBrainOpen(false)}
      />

      <CommandPalette
        open={commandOpen}
        items={commandItems}
        onSelect={handleCommandSelect}
        onClose={() => setCommandOpen(false)}
        closeOnEscape={false}
      />

      <VoiceStudioModal
        open={voiceStudioOpen}
        onClose={() => {
          setVoiceStudioOpen(false);
          refreshVoiceClipAvailability();
        }}
        visemeController={visemeController}
        closeOnEscape={false}
      />

      <Suspense fallback={null}>
        <CaseStudyLazy
          project={openCaseStudy}
          onClose={() => setOpenCaseStudy(null)}
          theme="dark"
          closeOnEscape={false}
        />
      </Suspense>
    </div>
  );
}
