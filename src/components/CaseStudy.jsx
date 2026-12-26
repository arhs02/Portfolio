import React, { useEffect, useCallback, useRef } from "react";
import { motion as Motion, AnimatePresence } from "framer-motion";
import { FiX, FiExternalLink } from "react-icons/fi";
import { FaGithub } from "react-icons/fa";
import ResponsiveImage from "./ResponsiveImage.jsx";

const THEME_STYLES = {
  light: {
    backdrop:
      "fixed inset-0 z-50 bg-[rgba(38,48,60,0.55)] backdrop-blur-sm flex items-center justify-center p-4",
    dialog:
      "ae-case-study-dialog relative w-full max-w-5xl max-h-[calc(100vh-2rem)] flex flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] shadow-xl",
    statusOverlay:
      "absolute left-4 top-4 rounded-full bg-[var(--paper-veil)] px-2.5 py-1 text-xs font-medium text-[var(--ink)]",
    statusInline:
      "mb-2 inline-block rounded-full border border-[var(--line)] bg-[var(--paper-veil)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink-dim)]",
    closeBtn:
      "absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--paper-veil)] border border-[var(--line)] text-[var(--ink)] transition-colors hover:text-[var(--accent)]",
    title: "display text-3xl text-[var(--ink)]",
    team: "mt-1 text-sm text-[var(--ink-dim)]",
    techChip:
      "rounded-md border border-[var(--line)] px-2 py-1 text-xs text-[var(--ink-dim)]",
    liveBtn:
      "inline-flex items-center gap-2 rounded-md btn-solid px-3 py-2 text-sm font-semibold",
    repoBtn:
      "inline-flex items-center gap-2 rounded-md border border-[var(--line)] hover:border-[var(--accent)] px-3 py-2 text-sm font-semibold",
    proseWrap: "prose prose-invert max-w-none",
    heading: "mb-2 text-lg font-semibold",
    body: "text-[var(--ink-dim)]",
    screenImg: "rounded-lg border border-[var(--line)]",
    link: "text-accent hover:underline",
  },
  dark: {
    backdrop:
      "fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4",
    dialog:
      "ae-case-study-dialog relative w-full max-w-5xl max-h-[calc(100vh-2rem)] flex flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0a1018]/92 text-stone-100 shadow-2xl backdrop-blur-2xl",
    statusOverlay:
      "absolute left-4 top-4 rounded-full border border-white/15 bg-[#0a1018]/85 px-2.5 py-1 font-mono text-xs font-medium text-stone-200 backdrop-blur-md",
    statusInline:
      "mb-2 inline-block rounded-full border border-white/15 bg-white/8 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-stone-200",
    closeBtn:
      "absolute right-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#0a1018]/85 text-stone-200 backdrop-blur-md transition-colors hover:border-[#e2b878]/65 hover:text-[#e2b878]",
    title: "font-serif text-3xl text-stone-50",
    team: "mt-1 text-sm text-stone-400",
    techChip:
      "rounded-md border border-white/15 bg-white/8 px-2 py-1 font-mono text-xs text-stone-200",
    liveBtn: "ae-btn-primary inline-flex items-center gap-2",
    repoBtn: "ae-btn-secondary inline-flex items-center gap-2",
    proseWrap: "max-w-none",
    heading:
      "mb-2 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-[#e2b878]",
    body: "text-sm leading-relaxed text-stone-300",
    screenImg: "rounded-lg border border-white/15",
    link: "text-[#e2b878] hover:underline",
  },
};

function isTopModal(dialogEl) {
  if (!dialogEl) return false;
  if (document.querySelector(".ae-cmd-dialog")) return false;
  const modals = [
    ...document.querySelectorAll('[role="dialog"][aria-modal="true"]'),
  ];
  return modals.length === 0 || modals[modals.length - 1] === dialogEl;
}

export default function CaseStudy({
  project,
  onClose,
  theme = "light",
  closeOnEscape = true,
}) {
  const isOpen = !!project;
  const resolvedTheme = theme === "dark" ? "dark" : "light";
  const styles = THEME_STYLES[resolvedTheme];
  const dialogRef = useRef(null);

  const escHandler = useCallback(
    (e) => {
      if (e.key !== "Escape") return;
      if (!isTopModal(dialogRef.current)) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation?.();
      onClose?.();
    },
    [onClose],
  );

  useEffect(() => {
    if (!isOpen) return;
    if (closeOnEscape) {
      document.addEventListener("keydown", escHandler);
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      if (closeOnEscape) {
        document.removeEventListener("keydown", escHandler);
      }
      document.body.style.overflow = prev;
    };
  }, [isOpen, closeOnEscape, escHandler]);

  if (!isOpen) return null;

  const {
    title,
    status,
    image,
    team,
    tech = [],
    demoLink,
    repoLink,
    caseStudy = {},
  } = project;

  const { problem, constraints, approach, results, highlights, links, images } =
    caseStudy;

  const renderListSection = (heading, items) => {
    if (!items?.length) return null;
    return (
      <section className="mb-6">
        <h4 className={styles.heading}>{heading}</h4>
        <ul className={`list-disc pl-5 space-y-1.5 ${styles.body}`}>
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      </section>
    );
  };

  return (
    <AnimatePresence>
      <Motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className={styles.backdrop}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        <Motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          data-theme={resolvedTheme}
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 20, opacity: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 24 }}
          className={styles.dialog}
        >
          {image && (
            <div className="relative h-56 w-full overflow-hidden flex-shrink-0">
              <ResponsiveImage
                src={image}
                alt=""
                className="h-full w-full object-cover"
                loading="eager"
              />
              {status && <span className={styles.statusOverlay}>{status}</span>}
            </div>
          )}

          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className={styles.closeBtn}
          >
            <FiX />
          </button>

          {/* Scrollable content area */}
          <div className="ae-case-study-scroll flex-1 overflow-y-auto overscroll-contain p-6 md:p-8">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                {!image && status && (
                  <span className={styles.statusInline}>{status}</span>
                )}
                <h3 className={styles.title}>{title}</h3>
                {team && <p className={styles.team}>{team}</p>}
                {tech?.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {tech.map((t) => (
                      <span key={t} className={styles.techChip}>
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                {demoLink && demoLink !== "#" && (
                  <a
                    href={demoLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.liveBtn}
                  >
                    <FiExternalLink /> Live
                  </a>
                )}
                {repoLink && repoLink !== "#" && (
                  <a
                    href={repoLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.repoBtn}
                  >
                    <FaGithub /> Code
                  </a>
                )}
              </div>
            </div>

            <div className={styles.proseWrap}>
              {problem && (
                <section className="mb-6">
                  <h4 className={styles.heading}>Problem</h4>
                  <p className={styles.body}>{problem}</p>
                </section>
              )}
              {renderListSection("Constraints", constraints)}
              {approach && (
                <section className="mb-6">
                  <h4 className={styles.heading}>Approach</h4>
                  <p className={`${styles.body} whitespace-pre-line`}>
                    {approach}
                  </p>
                </section>
              )}
              {renderListSection("Results", results)}
              {renderListSection("Highlights", highlights)}
              {images?.length > 0 && (
                <section className="mb-6">
                  <h4 className={styles.heading}>Screens</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {images.map((img, i) => {
                      // Accepts either a bare URL or { src, alt }. A figure
                      // that carries an argument deserves a real description,
                      // but older entries are plain strings.
                      const src = typeof img === "string" ? img : img.src;
                      const alt = typeof img === "string" ? "" : (img.alt ?? "");
                      return (
                        <ResponsiveImage
                          key={src ?? i}
                          src={src}
                          alt={alt}
                          className={styles.screenImg}
                          loading="lazy"
                        />
                      );
                    })}
                  </div>
                </section>
              )}
              {links?.length > 0 && (
                <section className="mb-2">
                  <h4 className={styles.heading}>Further Reading</h4>
                  <ul className={`list-disc pl-5 ${styles.body}`}>
                    {links.map(({ label, href }, i) => (
                      <li key={i}>
                        <a
                          className={styles.link}
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
        </Motion.div>
      </Motion.div>
    </AnimatePresence>
  );
}
