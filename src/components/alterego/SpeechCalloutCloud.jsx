import { motion as Motion, AnimatePresence } from "framer-motion";
import { FiArrowRight, FiX } from "react-icons/fi";

export default function SpeechCalloutCloud({
  visible,
  text,
  eyebrow,
  docked,
  isSpeaking,
  actionLabel,
  onAction,
  onDismiss,
  style,
  tailPosition = "bottom",
}) {
  return (
    <AnimatePresence>
      {visible && text && (
        <Motion.div
          key="callout-cloud"
          initial={{ opacity: 0, y: tailPosition === "top" ? -8 : 10, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: tailPosition === "top" ? -6 : 6, scale: 0.98 }}
          transition={{ type: "spring", stiffness: 320, damping: 28 }}
          style={style}
          className={`ae-callout ${
            docked ? "ae-callout--docked" : "ae-callout--hero"
          } ${tailPosition === "top" ? "ae-callout--tail-top" : ""}`}
          role="status"
          aria-live="polite"
        >
          <div className="ae-callout-header">
            <div className="flex items-center gap-2">
              {isSpeaking && (
                <span className="ae-mini-wave" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              )}
              <span className="ae-callout-eyebrow">
                {eyebrow || "Rahman"}
              </span>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="ae-callout-close"
              aria-label="Dismiss speech callout"
            >
              <FiX size={11} />
            </button>
          </div>

          <p className="ae-callout-text">{text}</p>

          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="ae-callout-action"
            >
              <span>{actionLabel}</span>
              <FiArrowRight size={11} />
            </button>
          )}

          <span className="ae-callout-tail" aria-hidden="true" />
        </Motion.div>
      )}
    </AnimatePresence>
  );
}
