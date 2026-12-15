import React from "react";
import { FiActivity, FiCpu, FiLayers, FiTool, FiX } from "react-icons/fi";

function formatScore(score) {
  const num = Number(score);
  return Number.isFinite(num) ? num.toFixed(2) : "0.00";
}

function computeBarPercent(score, maxScore) {
  const num = Number(score);
  if (!Number.isFinite(num) || num <= 0 || maxScore <= 0) return 0;
  return Math.max(6, Math.min(100, Math.round((num / maxScore) * 100)));
}

/**
 * Glass-box slide-over drawer displaying live RAG retrieval hits,
 * route selection, latency, active viewport checkpoint, and tool calls.
 */
export default function BrainInspectorDrawer({ open, trace, onClose }) {
  if (!open) return null;

  const docs = Array.isArray(trace?.retrievedDocs) ? trace.retrievedDocs : [];
  const maxScore = docs.reduce(
    (max, doc) => Math.max(max, Number(doc?.score) || 0),
    0,
  );
  const checkpointLabel = trace?.activeCheckpoint
    ? trace.activeCheckpoint.title ||
      trace.activeCheckpoint.entityId ||
      trace.activeCheckpoint.id
    : null;

  return (
    <aside
      className="ae-brain-drawer"
      role="dialog"
      aria-modal="false"
      aria-label="AI Brain Inspector"
    >
      <div className="ae-brain-header">
        <div>
          <p className="ae-brain-kicker">
            <FiCpu size={11} />
            <span>Glass-Box RAG Telemetry</span>
          </p>
          <h2 className="ae-brain-title">AI Brain Inspector</h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="ae-icon-btn"
          aria-label="Close brain inspector"
          title="Close"
        >
          <FiX size={13} />
        </button>
      </div>

      <div className="ae-brain-body">
        {!trace ? (
          <div className="ae-brain-empty">
            <span className="ae-brain-badge">Awaiting Turn</span>
            <p className="mt-2.5 text-sm font-medium text-stone-100">
              No turn captured yet
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-stone-300">
              Ask Rahman a question or dwell on any portfolio section to inspect
              live BM25 document scores, route selection, latency, and tool
              routing.
            </p>
          </div>
        ) : (
          <>
            <div className="ae-brain-stats">
              <div className="ae-brain-stat">
                <span className="ae-brain-label">
                  <FiActivity size={10} />
                  <span>Route</span>
                </span>
                <strong className="ae-brain-value">
                  {trace.route || "Local BM25"}
                </strong>
              </div>

              <div className="ae-brain-stat">
                <span className="ae-brain-label">Latency</span>
                <strong className="ae-brain-value">
                  {Number.isFinite(trace.latencyMs)
                    ? `${trace.latencyMs}ms`
                    : "—"}
                </strong>
              </div>
            </div>

            <section className="ae-brain-section">
              <h3 className="ae-brain-section-title">Active Checkpoint</h3>
              <div className="ae-brain-card">
                {checkpointLabel ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-stone-100">
                      {checkpointLabel}
                    </span>
                    {trace.activeCheckpoint.kind && (
                      <span className="ae-brain-chip">
                        {trace.activeCheckpoint.kind}
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-stone-400">
                    Overview / Freeform query
                  </p>
                )}
              </div>
            </section>

            <section className="ae-brain-section">
              <h3 className="ae-brain-section-title">
                <FiTool size={10} />
                <span>Tool Call</span>
              </h3>
              <div className="ae-brain-card">
                {trace.toolCall ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-stone-100">
                      {trace.toolCall.label || trace.toolCall.name}
                    </span>
                    {trace.toolCall.name && (
                      <code className="ae-brain-chip">
                        {trace.toolCall.name}
                      </code>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-stone-400">
                    Direct reply (no UI tool dispatched)
                  </p>
                )}
              </div>
            </section>

            <section className="ae-brain-section">
              <div className="flex items-center justify-between gap-2">
                <h3 className="ae-brain-section-title">
                  <FiLayers size={10} />
                  <span>Retrieved Context ({docs.length})</span>
                </h3>
                <span className="ae-brain-micro">
                  {trace.searchBackend === "rust-wasm"
                    ? `Rust/WASM · ${trace.retrievalUs ?? 0}µs`
                    : "BM25 Score"}
                </span>
              </div>

              {docs.length === 0 ? (
                <div className="ae-brain-card">
                  <p className="text-xs text-stone-400">
                    No matching corpus snippets retrieved for this turn.
                  </p>
                </div>
              ) : (
                <ul className="ae-brain-doc-list">
                  {docs.map((doc, idx) => {
                    const pct = computeBarPercent(doc?.score, maxScore);
                    return (
                      <li
                        key={doc?.id || `${doc?.title || "doc"}-${idx}`}
                        className="ae-brain-doc"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-stone-100">
                              {doc?.title || doc?.id}
                            </p>
                            {doc?.kind && (
                              <span className="ae-brain-micro">{doc.kind}</span>
                            )}
                          </div>
                          <span className="ae-brain-score-num">
                            {formatScore(doc?.score)}
                          </span>
                        </div>

                        <div
                          className="ae-brain-score-track"
                          role="progressbar"
                          aria-label={`BM25 score for ${doc?.title || "document"}`}
                          aria-valuenow={Number(doc?.score) || 0}
                          aria-valuemin={0}
                          aria-valuemax={maxScore || 1}
                        >
                          <div
                            className="ae-brain-score-fill"
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        {doc?.preview && (
                          <p className="ae-brain-preview">{doc.preview}</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
