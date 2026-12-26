import React, { useEffect, useRef, useState } from "react";
import { FiDownload, FiMic, FiPlay, FiSquare, FiTrash2, FiX } from "react-icons/fi";
import { getCheckpointById } from "../../ai/checkpoints.js";
import { speakWithVisemes } from "../../ai/voiceEngine.js";
import {
  deleteLocalVoiceClip,
  getLocalVoiceClipBlob,
  listLocalVoiceClipIds,
  loadStaticVoiceManifest,
  saveLocalVoiceClip,
} from "../../ai/voiceStudioStore.js";

// eslint-disable-next-line react-refresh/only-export-components -- Script IDs exported alongside VoiceStudioModal for Voice Studio and unit tests
export const VOICE_SCRIPT_IDS = [
  "hero",
  "section-experience",
  "section-projects",
  "section-resume",
  "section-skills",
  "section-contact",
  "exp-blovo",
  "exp-suny",
  "exp-youro",
  "exp-goodz",
  "proj-dualwield",
  "proj-l-grip",
  "proj-immersestate",
  "proj-pantry",
];

function pickRecorderMimeType() {
  if (typeof window === "undefined" || typeof window.MediaRecorder === "undefined") {
    return "";
  }
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  for (const type of candidates) {
    if (typeof window.MediaRecorder.isTypeSupported === "function" && window.MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return "";
}

function downloadBlob(blob, filename) {
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function VoiceStudioModal({
  open,
  onClose,
  visemeController,
  closeOnEscape = true,
}) {
  const [localIds, setLocalIds] = useState([]);
  const [staticClips, setStaticClips] = useState({});
  const [recordingId, setRecordingId] = useState(null);
  const [previewId, setPreviewId] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const stopPreviewRef = useRef(null);

  const refreshClipLists = async () => {
    const [ids, manifest] = await Promise.all([
      listLocalVoiceClipIds(),
      loadStaticVoiceManifest(),
    ]);
    setLocalIds(ids);
    setStaticClips(manifest || {});
  };

  useEffect(() => {
    if (!open) return;
    refreshClipLists();
    return () => {
      stopPreviewRef.current?.();
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore recorder stop errors
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks?.().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open || !closeOnEscape) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose?.();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, closeOnEscape, onClose]);

  if (!open) return null;

  const stopActiveRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    setRecordingId(null);
  };

  const handleRecord = async (clipId) => {
    setErrorMsg("");
    stopPreviewRef.current?.();

    if (recordingId === clipId) {
      stopActiveRecording();
      return;
    }

    stopActiveRecording();

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof window.MediaRecorder === "undefined"
    ) {
      setErrorMsg("Microphone recording is not available in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickRecorderMimeType();
      const recorder = mimeType
        ? new window.MediaRecorder(stream, { mimeType })
        : new window.MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const type = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        stream.getTracks?.().forEach((t) => t.stop());
        streamRef.current = null;
        if (blob.size > 0) {
          await saveLocalVoiceClip(clipId, blob);
          await refreshClipLists();
        }
        setRecordingId((prev) => (prev === clipId ? null : prev));
      };

      recorderRef.current = recorder;
      setRecordingId(clipId);
      recorder.start();
    } catch {
      setErrorMsg("Microphone permission was denied or unavailable.");
      setRecordingId(null);
    }
  };

  const handlePreview = (clipId, text) => {
    stopPreviewRef.current?.();
    if (previewId === clipId) {
      setPreviewId(null);
      return;
    }
    setPreviewId(clipId);
    stopPreviewRef.current = speakWithVisemes({
      text,
      clipId,
      visemeController,
      muted: false,
      onDone: () => setPreviewId((prev) => (prev === clipId ? null : prev)),
    });
  };

  const handleDownloadClip = async (clipId) => {
    const blob = await getLocalVoiceClipBlob(clipId);
    if (!blob) return;
    const ext = blob.type?.includes("mp4") ? "m4a" : "webm";
    downloadBlob(blob, `${clipId}.${ext}`);
  };

  const handleDeleteClip = async (clipId) => {
    stopPreviewRef.current?.();
    await deleteLocalVoiceClip(clipId);
    await refreshClipLists();
  };

  const handleExportManifest = async () => {
    const clips = { ...staticClips };
    for (const id of localIds) {
      const blob = await getLocalVoiceClipBlob(id);
      const ext = blob?.type?.includes("mp4") ? "m4a" : "webm";
      clips[id] = `${id}.${ext}`;
    }
    const json = JSON.stringify({ clips }, null, 2);
    downloadBlob(new Blob([json], { type: "application/json" }), "manifest.json");
  };

  const localSet = new Set(localIds);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Voice Recording Studio"
        className="ae-voice-dialog relative flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0a1018]/95 text-stone-100 shadow-2xl backdrop-blur-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-5">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#e2b878]">
              Real Voice Studio · $0 Local IndexedDB
            </p>
            <h2 className="mt-1 font-serif text-2xl text-stone-50">
              Record Your Voice Intros
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-stone-400">
              Clips save locally right away so your 3D bust speaks in your voice.
              Download them with <code className="text-[#e2b878]">manifest.json</code> into{" "}
              <code className="text-[#e2b878]">public/audio/</code> when ready to deploy.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {localIds.length > 0 && (
              <button
                type="button"
                onClick={handleExportManifest}
                className="ae-btn-secondary inline-flex items-center gap-1.5"
              >
                <FiDownload size={12} /> manifest.json
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="ae-icon-btn h-8 w-8"
              aria-label="Close voice studio"
            >
              <FiX size={14} />
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mx-6 mt-4 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {errorMsg}
          </div>
        )}

        <div className="flex-1 space-y-2.5 overflow-y-auto px-6 py-5">
          {VOICE_SCRIPT_IDS.map((id) => {
            const cp = getCheckpointById(id);
            if (!cp) return null;
            const hasLocal = localSet.has(id);
            const hasStatic = Boolean(staticClips[id]);
            const isRec = recordingId === id;
            const isPrev = previewId === id;

            return (
              <div
                key={id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-stone-100">
                      {cp.title}
                    </span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-stone-400">
                      {id}
                    </span>
                    {hasLocal ? (
                      <span className="rounded-full border border-emerald-400/35 bg-emerald-400/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                        Recorded
                      </span>
                    ) : hasStatic ? (
                      <span className="rounded-full border border-[#e2b878]/35 bg-[#e2b878]/10 px-2 py-0.5 font-mono text-[10px] text-[#e2b878]">
                        Published
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1.5 text-sm leading-snug text-stone-300">
                    “{cp.narration}”
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleRecord(id)}
                    className={
                      isRec
                        ? "ae-btn-primary inline-flex items-center gap-1.5 !bg-rose-500 !border-rose-400 !text-white"
                        : "ae-btn-primary inline-flex items-center gap-1.5"
                    }
                  >
                    {isRec ? <FiSquare size={11} /> : <FiMic size={11} />}
                    {isRec ? "Stop" : hasLocal ? "Re-record" : "Record"}
                  </button>

                  {(hasLocal || hasStatic) && (
                    <button
                      type="button"
                      onClick={() => handlePreview(id, cp.narration)}
                      className="ae-btn-secondary inline-flex items-center gap-1"
                    >
                      <FiPlay size={11} /> {isPrev ? "Stop" : "Play"}
                    </button>
                  )}

                  {hasLocal && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDownloadClip(id)}
                        className="ae-icon-btn"
                        aria-label={`Download ${id}`}
                        title="Download audio clip"
                      >
                        <FiDownload size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteClip(id)}
                        className="ae-icon-btn"
                        aria-label={`Delete ${id}`}
                        title="Delete local recording"
                      >
                        <FiTrash2 size={12} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
