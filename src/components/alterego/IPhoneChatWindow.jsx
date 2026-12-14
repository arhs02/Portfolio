import { useEffect, useRef, useState } from "react";
import {
  FiMic,
  FiMicOff,
  FiSend,
  FiVolume2,
  FiVolumeX,
  FiMinimize2,
  FiMessageSquare,
  FiZap,
} from "react-icons/fi";

export default function IPhoneChatWindow({
  messages,
  aiState,
  muted,
  onToggleMute,
  isListening,
  sttSupported,
  interimTranscript,
  onToggleMic,
  onSendMessage,
  quickPrompts,
  collapsed,
  onToggleCollapse,
  engineLabel,
}) {
  const [input, setInput] = useState("");
  const scrollRef = useRef(null);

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
      <button
        type="button"
        onClick={onToggleCollapse}
        className="ae-iphone-pill"
        aria-label="Open Alter Ego iPhone chat window"
      >
        <span className={`ae-status-dot ae-status-dot--${aiState}`} />
        <FiMessageSquare className="text-sky-300" size={15} />
        <span>Ask Rahman AI</span>
        <span className="ae-pill-count">{messages.length}</span>
      </button>
    );
  }

  const islandLabel =
    aiState === "listening"
      ? "Listening…"
      : aiState === "thinking"
        ? "Retrieving…"
        : aiState === "speaking"
          ? "Speaking"
          : "Jarvis · $0 RAG";

  return (
    <aside
      className="ae-iphone-shell"
      aria-label="Alter Ego iPhone conversation window"
    >
      <div className="ae-iphone-bezel">
        {/* Top bar + Interactive Dynamic Island */}
        <div className="ae-iphone-top">
          <span className="ae-iphone-time">ARHS · OS</span>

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

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleMute}
              className="ae-icon-btn"
              title={muted ? "Unmute Jarvis voice" : "Mute Jarvis voice"}
              aria-label={muted ? "Unmute Jarvis voice" : "Mute Jarvis voice"}
            >
              {muted ? <FiVolumeX size={13} /> : <FiVolume2 size={13} />}
            </button>
            <button
              type="button"
              onClick={onToggleCollapse}
              className="ae-icon-btn"
              title="Minimize iPhone chat"
              aria-label="Minimize iPhone chat"
            >
              <FiMinimize2 size={13} />
            </button>
          </div>
        </div>

        {/* Scrollable chat thread */}
        <div ref={scrollRef} className="ae-iphone-messages">
          {messages.map((msg) => (
            <div
              key={msg.id}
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
                  <div className="ae-tool-chip">
                    <FiZap size={10} />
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
            </div>
          ))}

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
        <div className="ae-quick-prompts" aria-label="Quick prompts">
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
                  : "Speak via Web Speech API ($0)"
                : "Voice input not supported in this browser — use text input"
            }
            aria-label={isListening ? "Stop voice input" : "Start voice input"}
          >
            {isListening ? <FiMicOff size={15} /> : <FiMic size={15} />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Jarvis anything…"
            className="ae-chat-input"
            aria-label="Message Rahman AI Alter Ego"
          />

          <button
            type="submit"
            disabled={!input.trim()}
            className="ae-send-btn"
            aria-label="Send message"
          >
            <FiSend size={14} />
          </button>
        </form>

        <div className="ae-iphone-footer">
          <span className="ae-engine-label">{engineLabel}</span>
          <span className="ae-home-indicator" aria-hidden="true" />
        </div>
      </div>
    </aside>
  );
}
