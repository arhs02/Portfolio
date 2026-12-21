import React, { useEffect, useRef, useState } from "react";
import { motion as Motion, AnimatePresence } from "framer-motion";
import {
  FiArrowRight,
  FiArrowUp,
  FiCpu,
  FiMessageCircle,
  FiMic,
  FiMicOff,
  FiMinimize2,
  FiSliders,
  FiVolume2,
  FiVolumeX,
} from "react-icons/fi";

function formatClock() {
  return new Date().toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function IPhoneChatWindow({
  messages,
  aiState,
  muted,
  onToggleMute,
  isListening,
  sttSupported,
  handsFree,
  onToggleHandsFree,
  interimTranscript,
  onToggleMic,
  onSendMessage,
  quickPrompts,
  collapsed,
  onToggleCollapse,
  onToggleSettings,
  brainOpen = false,
  onToggleBrain,
}) {
  const [input, setInput] = useState("");
  const [clockLabel, setClockLabel] = useState(formatClock);
  const scrollRef = useRef(null);

  useEffect(() => {
    const id = setInterval(() => setClockLabel(formatClock()), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, aiState, interimTranscript]);

  const submitText = (text) => {
    const trimmed = String(text ?? input).trim();
    if (!trimmed) return;
    setInput("");
    onSendMessage(trimmed);
  };

  if (collapsed) {
    return (
      <Motion.button
        type="button"
        initial={{ opacity: 0, y: 12, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 28 }}
        onClick={onToggleCollapse}
        className="ae-iphone-pill"
        aria-label="Open conversation sheet"
      >
        <span className={`ae-status-dot ae-status-dot--${aiState}`} />
        <FiMessageCircle size={15} />
        <span>Ask Rahman</span>
        <span className="ae-pill-count">{messages.length}</span>
      </Motion.button>
    );
  }

  const islandLabel =
    aiState === "listening"
      ? "Listening"
      : aiState === "thinking"
        ? "Thinking"
        : aiState === "speaking"
          ? "Speaking"
          : "Online";

  return (
    <Motion.aside
      initial={{ opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 280, damping: 28 }}
      className="ae-iphone-shell"
      aria-label="Conversation window"
    >
      <div className="ae-iphone-bezel">
        {/* Top bar + Minimal Dynamic Island */}
        <div className="ae-iphone-top">
          <span className="ae-iphone-time">{clockLabel}</span>

          <div
            className={`ae-dynamic-island ${
              aiState !== "idle" ? "ae-dynamic-island--active" : ""
            }`}
          >
            <span className={`ae-status-dot ae-status-dot--${aiState}`} />
            <span className="ae-island-label">{islandLabel}</span>
            {aiState === "speaking" && (
              <span className="ae-mini-wave" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {sttSupported && (
              <button
                type="button"
                onClick={onToggleHandsFree}
                className={`ae-handsfree-btn ${
                  handsFree ? "ae-handsfree-btn--active" : ""
                }`}
                title={
                  handsFree
                    ? "Hands-free conversation active — click to pause"
                    : "Enable hands-free back-and-forth voice"
                }
              >
                {handsFree ? "Live" : "Voice"}
              </button>
            )}
            <button
              type="button"
              onClick={onToggleMute}
              className="ae-icon-btn"
              title={muted ? "Unmute voice" : "Mute voice"}
              aria-label={muted ? "Unmute voice" : "Mute voice"}
            >
              {muted ? <FiVolumeX size={12} /> : <FiVolume2 size={12} />}
            </button>
            <button
              type="button"
              onClick={() => onToggleBrain?.()}
              className={`ae-icon-btn ${brainOpen ? "ae-icon-btn--active" : ""}`}
              title="Inspect RAG & tool-call trace"
              aria-label="Inspect AI brain"
              aria-pressed={Boolean(brainOpen)}
            >
              <FiCpu size={12} />
            </button>
            <button
              type="button"
              onClick={onToggleSettings}
              className="ae-icon-btn"
              title="Model settings"
              aria-label="Model settings"
            >
              <FiSliders size={12} />
            </button>
            <button
              type="button"
              onClick={onToggleCollapse}
              className="ae-icon-btn"
              title="Minimize window"
              aria-label="Minimize window"
            >
              <FiMinimize2 size={12} />
            </button>
          </div>
        </div>

        {/* Scrollable chat thread */}
        <div ref={scrollRef} className="ae-iphone-messages">
          <AnimatePresence initial={false}>
            {messages.map((msg) => (
              <Motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className={`ae-msg-row ${
                  msg.role === "user" ? "ae-msg-row--user" : "ae-msg-row--assistant"
                }`}
              >
                <div
                  className={`ae-msg-bubble ${
                    msg.role === "user"
                      ? "ae-msg-bubble--user"
                      : "ae-msg-bubble--assistant"
                  }`}
                >
                  {msg.toolCall && (
                    <div className="ae-context-pill">
                      <FiArrowRight size={10} />
                      <span>{msg.toolCall.label}</span>
                    </div>
                  )}
                  <p>{msg.text}</p>
                  {msg.suggestions?.length > 0 && (
                    <div className="ae-inline-chips">
                      {msg.suggestions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => submitText(s)}
                          className="ae-inline-chip"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <span className="ae-msg-time">{msg.time}</span>
              </Motion.div>
            ))}
          </AnimatePresence>

          {interimTranscript && (
            <div className="ae-msg-row ae-msg-row--user">
              <div className="ae-msg-bubble ae-msg-bubble--interim">
                {interimTranscript}…
              </div>
            </div>
          )}

          {aiState === "thinking" && (
            <div className="ae-msg-row ae-msg-row--assistant">
              <div className="ae-msg-bubble ae-msg-bubble--assistant ae-typing">
                <span />
                <span />
                <span />
              </div>
            </div>
          )}
        </div>

        {/* Quick starter prompts */}
        <div className="ae-quick-prompts" aria-label="Suggested topics">
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => submitText(prompt)}
              className="ae-quick-chip"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Input bar */}
        <form
          className="ae-iphone-inputbar"
          onSubmit={(e) => {
            e.preventDefault();
            submitText();
          }}
        >
          <button
            type="button"
            onClick={onToggleMic}
            disabled={!sttSupported}
            className={`ae-mic-btn ${isListening ? "ae-mic-btn--active" : ""}`}
            title={
              sttSupported
                ? isListening
                  ? "Stop voice input"
                  : "Speak"
                : "Voice input unavailable in this browser"
            }
            aria-label={isListening ? "Stop voice input" : "Start voice input"}
          >
            {isListening ? <FiMicOff size={14} /> : <FiMic size={14} />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message…"
            className="ae-chat-input"
            aria-label="Message Rahman"
          />

          <button
            type="submit"
            disabled={!input.trim()}
            className="ae-send-btn"
            aria-label="Send message"
          >
            <FiArrowUp size={14} />
          </button>
        </form>

        <div className="ae-iphone-footer">
          <span className="ae-home-indicator" aria-hidden="true" />
        </div>
      </div>
    </Motion.aside>
  );
}
