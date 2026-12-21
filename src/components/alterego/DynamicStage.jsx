import { useEffect, useMemo, useState, lazy, Suspense } from "react";
import { motion as Motion } from "framer-motion";
import {
  FiArrowLeft,
  FiCheck,
  FiCopy,
  FiDownload,
  FiExternalLink,
  FiPrinter,
  FiSearch,
  FiX,
} from "react-icons/fi";
import { FaEnvelope, FaGithub, FaLinkedin } from "react-icons/fa";
import experience, {
  formatMonths,
  monthsIn,
  tenure,
} from "../../data/experience.js";
import projects from "../../data/projects.js";
import resumePdf from "../../data/Resume.pdf";
import { PROFILE } from "../../ai/knowledgeIndex.js";
import { projectCheckpointId } from "../../ai/checkpoints.js";

const PdfCanvasLazy = lazy(() => import("../PdfCanvasFallback.jsx"));

const PROJECT_FILTERS = [
  { id: "all", label: "All" },
  { id: "ai-ml", label: "AI & ML" },
  { id: "full-stack", label: "Full-Stack" },
  { id: "mobile", label: "Mobile" },
  { id: "systems", label: "Systems" },
];

function classifyProject(p) {
  const hay = `${p.title} ${p.description} ${(p.tech || []).join(" ")}`.toLowerCase();
  const tags = [];
  if (/(pytorch|lora|rag|llm|faiss|clip|langchain|langgraph|gemini|claude|ml|reinforcement|opencv|yolo|hugging)/.test(hay)) {
    tags.push("ai-ml");
  }
  if (/(react native|expo|ios|mobile|swift|wallpaper)/.test(hay)) {
    tags.push("mobile");
  }
  if (/(postgres|express|node|spring|fastapi|supabase|vercel|next|prisma|graphql|rest)/.test(hay)) {
    tags.push("full-stack");
  }
  if (/(kafka|docker|c\b|c\+\+|os|kernel|scheduler|redis|neo4j)/.test(hay)) {
    tags.push("systems");
  }
  return tags;
}

function formatBullet(text) {
  return String(text || "")
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    .map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={i} className="font-semibold text-stone-50">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return (
          <code
            key={i}
            className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[12px] text-[#f3dfb8] border border-white/15"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return part;
    });
}

function ExperienceDetailModal({ role, onClose }) {
  if (!role) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <Motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 28 }}
        role="dialog"
        aria-modal="true"
        aria-label={`${role.company} — ${role.role}`}
        className="ae-paper-panel relative max-h-[88vh] w-full max-w-3xl overflow-y-auto p-6 sm:p-9"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close detail"
          className="ae-icon-btn absolute right-5 top-5 h-9 w-9"
        >
          <FiX size={15} />
        </button>

        <div className="pr-10">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="ae-eyebrow-pill">{tenure(role)}</span>
            <span className="font-mono text-xs text-stone-400">{role.location}</span>
          </div>
          <h2 className="mt-2 font-serif text-3xl text-stone-50 sm:text-4xl">
            {role.company}
          </h2>
          <p className="mt-1 text-sm text-[#e2b878]">
            {role.role}
            {role.project ? ` — ${role.project}` : ""}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {role.stack.map((t) => (
            <span key={t} className="ae-tech-chip">
              {t}
            </span>
          ))}
        </div>

        <div className="mt-6 space-y-6">
          {role.stints.map((st) => (
            <div key={st.period}>
              <div className="mb-3 flex items-center justify-between border-b border-white/15 pb-2 font-mono text-xs text-stone-400">
                <span>{st.period}</span>
                <span>{formatMonths(monthsIn(st.start, st.end, st.months))}</span>
              </div>
              {st.sections.map((sec) => (
                <section key={sec.title} className="mt-5">
                  <h3 className="mb-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#e2b878]">
                    {sec.title}
                  </h3>
                  <ul className="list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-stone-300">
                    {sec.bullets.map((b, i) => (
                      <li key={i}>{formatBullet(b)}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ))}
        </div>
      </Motion.div>
    </div>
  );
}

function ProjectCardEditorial({
  project,
  onOpenCaseStudy,
  index = 0,
  highlighted = false,
}) {
  const cpId = projectCheckpointId(project.title);
  return (
    <Motion.article
      data-checkpoint={cpId}
      data-spotlight={highlighted ? "true" : undefined}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.03, 0.22) }}
      className="ae-paper-card flex flex-col"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-stone-400">
        <span>{project.status}</span>
        <span>{project.year}</span>
      </div>
      <h3 className="font-serif text-2xl leading-snug text-stone-50">
        {project.title}
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-stone-300">
        {project.description}
      </p>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {(project.tech || []).slice(0, 6).map((t) => (
          <span key={t} className="ae-tech-chip">
            {t}
          </span>
        ))}
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
        <button
          type="button"
          onClick={() => onOpenCaseStudy(project)}
          className="ae-btn-primary"
        >
          Case study
        </button>
        {project.demoLink && project.demoLink !== "#" && (
          <a
            href={project.demoLink}
            target="_blank"
            rel="noopener noreferrer"
            className="ae-btn-secondary inline-flex items-center gap-1.5"
          >
            <FiExternalLink size={12} /> Demo
          </a>
        )}
        {project.repoLink && project.repoLink !== "#" && (
          <a
            href={project.repoLink}
            target="_blank"
            rel="noopener noreferrer"
            className="ae-btn-secondary inline-flex items-center gap-1.5"
          >
            <FaGithub size={12} /> Code
          </a>
        )}
      </div>
    </Motion.article>
  );
}

export default function DynamicStage({
  activeView,
  spotlight,
  highlightedCheckpointId,
  onNavigate,
  onOpenCaseStudy,
  onAskPrompt,
  onFocusImpulse,
  prefersReduced = false,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterId, setFilterId] = useState("all");
  const [openRole, setOpenRole] = useState(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    if (!highlightedCheckpointId) return;
    const el = document.querySelector(
      `[data-checkpoint="${highlightedCheckpointId}"]`,
    );
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [highlightedCheckpointId, activeView]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      const matchesFilter =
        filterId === "all" || classifyProject(p).includes(filterId);
      const matchesSearch =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        (p.tech || []).some((t) => t.toLowerCase().includes(q));
      return matchesFilter && matchesSearch;
    });
  }, [searchQuery, filterId]);

  const spotlightProjects = useMemo(() => {
    if (spotlight?.spotlightType !== "projects" || !spotlight.titles?.length) {
      return [];
    }
    const set = new Set(spotlight.titles);
    return projects.filter((p) => set.has(p.title));
  }, [spotlight]);

  const spotlightRole = useMemo(() => {
    if (spotlight?.spotlightType !== "experience") return null;
    return experience.find((r) => r.id === spotlight.companyId) || null;
  }, [spotlight]);

  if (activeView === "hero") return null;

  const copyEmail = () => {
    navigator.clipboard?.writeText(PROFILE.email).catch(() => {});
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 1800);
  };

  return (
    <Motion.section
      key={activeView}
      initial={
        prefersReduced
          ? { opacity: 0 }
          : { opacity: 0, x: 24, scale: 0.985 }
      }
      animate={{ opacity: 1, x: 0, scale: 1 }}
      transition={{ duration: prefersReduced ? 0.12 : 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="ae-stage"
      aria-live="polite"
    >
      <div className="ae-stage-header">
        <button
          type="button"
          onClick={() => onNavigate("hero")}
          className="ae-btn-secondary inline-flex items-center gap-1.5"
        >
          <FiArrowLeft size={13} /> Overview
        </button>
        <span className="ae-eyebrow-pill">
          {activeView === "spotlight"
            ? "Selected"
            : activeView === "projects"
              ? "Work"
              : activeView}
        </span>
      </div>

      {/* SPOTLIGHT: Curated view from conversation */}
      {activeView === "spotlight" && (
        <div className="space-y-6">
          {spotlightProjects.length > 0 && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="ae-section-kicker">Curated Selection</p>
                  <h2 className="mt-1 font-serif text-3xl text-stone-50 sm:text-4xl">
                    Selected Work
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("projects")}
                  className="ae-btn-secondary"
                >
                  View all {projects.length} projects
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {spotlightProjects.map((p, i) => (
                  <ProjectCardEditorial
                    key={p.title}
                    project={p}
                    index={i}
                    highlighted={
                      highlightedCheckpointId === projectCheckpointId(p.title)
                    }
                    onOpenCaseStudy={onOpenCaseStudy}
                  />
                ))}
              </div>
            </>
          )}

          {spotlightRole && (
            <div
              data-checkpoint={`exp-${spotlightRole.id}`}
              data-spotlight={
                highlightedCheckpointId === `exp-${spotlightRole.id}`
                  ? "true"
                  : undefined
              }
              className="ae-paper-panel p-6 sm:p-8"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="ae-eyebrow-pill">
                      {spotlightRole.stints[0]?.period}
                    </span>
                    {spotlightRole.stints.some((s) => s.current) && (
                      <span className="ae-now-badge">Present</span>
                    )}
                  </div>
                  <h2 className="mt-2 font-serif text-3xl text-stone-50 sm:text-4xl">
                    {spotlightRole.company}
                  </h2>
                  <p className="text-sm text-[#e2b878]">
                    {spotlightRole.role} · {spotlightRole.location}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenRole(spotlightRole)}
                    className="ae-btn-primary"
                  >
                    Full breakdown
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate("experience")}
                    className="ae-btn-secondary"
                  >
                    All roles
                  </button>
                </div>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-stone-300">
                {spotlightRole.blurb}
              </p>

              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {spotlightRole.headline.map((h) => (
                  <div key={h.label} className="ae-metric-box">
                    <div className="font-serif text-2xl text-stone-50">{h.value}</div>
                    <div className="mt-0.5 text-xs text-stone-400">{h.label}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* EXPERIENCE SUB-PAGE */}
      {activeView === "experience" && (
        <div data-checkpoint="section-experience" className="space-y-5">
          <div>
            <p className="ae-section-kicker">Timeline</p>
            <h2 className="mt-1 font-serif text-3xl text-stone-50 sm:text-4xl">
              Experience ({experience.length} Roles)
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {experience.map((role, idx) => {
              const isCurrent = role.stints.some((s) => s.current);
              const cpId = `exp-${role.id}`;
              return (
                <Motion.article
                  key={role.id}
                  data-checkpoint={cpId}
                  data-spotlight={
                    highlightedCheckpointId === cpId ? "true" : undefined
                  }
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.26, delay: idx * 0.04 }}
                  className="ae-paper-card flex flex-col"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-stone-400">
                      0{idx + 1} · {tenure(role)}
                    </span>
                    {isCurrent && <span className="ae-now-badge">Present</span>}
                  </div>
                  <h3 className="mt-2 font-serif text-2xl text-stone-50">
                    {role.company}
                  </h3>
                  <p className="text-xs font-medium text-[#e2b878]">
                    {role.role} · {role.stints[0]?.period}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-stone-300">
                    {role.blurb}
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    {role.headline.slice(0, 2).map((h) => (
                      <div key={h.label} className="ae-metric-box">
                        <div className="font-serif text-xl text-stone-50">
                          {h.value}
                        </div>
                        <div className="text-[11px] text-stone-400">{h.label}</div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {role.stack.slice(0, 5).map((t) => (
                      <span key={t} className="ae-tech-chip">
                        {t}
                      </span>
                    ))}
                  </div>
                  <div className="mt-auto pt-5">
                    <button
                      type="button"
                      onClick={() => setOpenRole(role)}
                      className="ae-btn-primary"
                    >
                      Read more
                    </button>
                  </div>
                </Motion.article>
              );
            })}
          </div>
        </div>
      )}

      {/* PROJECTS SUB-PAGE */}
      {activeView === "projects" && (
        <div data-checkpoint="section-projects" className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="ae-section-kicker">Archive</p>
              <h2 className="mt-1 font-serif text-3xl text-stone-50 sm:text-4xl">
                Projects ({filteredProjects.length})
              </h2>
            </div>

            <div className="relative w-full sm:w-64">
              <FiSearch
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by name or stack…"
                className="ae-search-input"
                aria-label="Filter projects"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {PROJECT_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterId(f.id)}
                className={`ae-filter-chip ${
                  filterId === f.id ? "ae-filter-chip--active" : ""
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredProjects.map((p, i) => (
              <ProjectCardEditorial
                key={p.title}
                project={p}
                index={i}
                highlighted={
                  highlightedCheckpointId === projectCheckpointId(p.title)
                }
                onOpenCaseStudy={onOpenCaseStudy}
              />
            ))}
          </div>
        </div>
      )}

      {/* RESUME SUB-PAGE */}
      {activeView === "resume" && (
        <div data-checkpoint="section-resume" className="ae-paper-panel p-5 sm:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="ae-section-kicker">One-Page PDF</p>
              <h2 className="font-serif text-3xl text-stone-50 sm:text-4xl">
                Resume
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={resumePdf}
                target="_blank"
                rel="noopener noreferrer"
                className="ae-btn-secondary inline-flex items-center gap-1.5"
              >
                <FiExternalLink size={13} /> View
              </a>
              <a
                href={resumePdf}
                download="Rahman_Hussain_Resume.pdf"
                className="ae-btn-primary inline-flex items-center gap-1.5"
              >
                <FiDownload size={13} /> Download PDF
              </a>
              <button
                type="button"
                onClick={() => window.print()}
                className="ae-btn-secondary inline-flex items-center gap-1.5"
              >
                <FiPrinter size={13} /> Print
              </button>
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-white/15 bg-white/95 p-3">
            <Suspense
              fallback={
                <div className="py-12 text-center text-sm text-stone-600">
                  Rendering resume…
                </div>
              }
            >
              <PdfCanvasLazy src={resumePdf} height={0.72} />
            </Suspense>
          </div>
        </div>
      )}

      {/* SKILLS SUB-PAGE */}
      {activeView === "skills" && (
        <div data-checkpoint="section-skills" className="space-y-5">
          <div>
            <p className="ae-section-kicker">Select any skill for context</p>
            <h2 className="mt-1 font-serif text-3xl text-stone-50 sm:text-4xl">
              Engineering Toolkit
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {PROFILE.skillGroups.map((grp) => (
              <div key={grp.group} className="ae-paper-card">
                <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#e2b878]">
                  {grp.group}
                </h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {grp.items.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onMouseEnter={() => onFocusImpulse?.()}
                      onFocus={() => onFocusImpulse?.()}
                      onClick={() => {
                        onFocusImpulse?.();
                        onAskPrompt(`Where have you used ${item}?`);
                      }}
                      className="ae-skill-pill"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CONTACT SUB-PAGE */}
      {activeView === "contact" && (
        <div data-checkpoint="section-contact" className="ae-paper-panel p-6 sm:p-9">
          <p className="ae-section-kicker">San Francisco, CA</p>
          <h2 className="mt-1 font-serif text-3xl text-stone-50 sm:text-4xl">
            Get in Touch
          </h2>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-stone-300">
            Always happy to discuss AI engineering, distributed systems, or
            full-stack product architecture.
          </p>

          <div className="mt-6 space-y-3">
            <div className="ae-contact-row">
              <div className="flex items-center gap-3">
                <FaEnvelope className="text-[#e2b878]" />
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-wider text-stone-400">
                    Email
                  </div>
                  <a
                    href={`mailto:${PROFILE.email}`}
                    className="text-sm font-medium text-stone-50 hover:text-[#e2b878]"
                  >
                    {PROFILE.email}
                  </a>
                </div>
              </div>
              <button
                type="button"
                onClick={copyEmail}
                className="ae-btn-secondary inline-flex items-center gap-1.5"
              >
                {copiedEmail ? <FiCheck size={13} /> : <FiCopy size={13} />}
                {copiedEmail ? "Copied" : "Copy"}
              </button>
            </div>

            <a
              href={PROFILE.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="ae-contact-row hover:border-[#e2b878]/50"
            >
              <div className="flex items-center gap-3">
                <FaLinkedin className="text-[#e2b878]" />
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-wider text-stone-400">
                    LinkedIn
                  </div>
                  <div className="text-sm font-medium text-stone-50">
                    /in/rahman-hussain
                  </div>
                </div>
              </div>
              <FiExternalLink size={14} className="text-stone-400" />
            </a>

            <a
              href={PROFILE.github}
              target="_blank"
              rel="noopener noreferrer"
              className="ae-contact-row hover:border-[#e2b878]/50"
            >
              <div className="flex items-center gap-3">
                <FaGithub className="text-[#e2b878]" />
                <div>
                  <div className="font-mono text-[11px] uppercase tracking-wider text-stone-400">
                    GitHub
                  </div>
                  <div className="text-sm font-medium text-stone-50">/arhs02</div>
                </div>
              </div>
              <FiExternalLink size={14} className="text-stone-400" />
            </a>
          </div>
        </div>
      )}

      <ExperienceDetailModal
        role={openRole}
        onClose={() => setOpenRole(null)}
      />
    </Motion.section>
  );
}
