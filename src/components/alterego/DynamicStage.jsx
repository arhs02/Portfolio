import { useMemo, useState, lazy, Suspense } from "react";
import {
  FiArrowLeft,
  FiCheck,
  FiCopy,
  FiDownload,
  FiExternalLink,
  FiPrinter,
  FiSearch,
  FiX,
  FiZap,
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

const PdfCanvasLazy = lazy(() => import("../PdfCanvasFallback.jsx"));

const PROJECT_FILTERS = [
  { id: "all", label: "All" },
  { id: "ai-ml", label: "AI / ML" },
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
        return <strong key={i} className="text-slate-100">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return (
          <code
            key={i}
            className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[12px] text-sky-300"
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${role.company} — ${role.role}`}
        className="ae-glass-panel relative max-h-[88vh] w-full max-w-3xl overflow-y-auto p-6 sm:p-8"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close experience detail"
          className="ae-icon-btn absolute right-5 top-5 h-9 w-9"
        >
          <FiX size={16} />
        </button>

        <div className="pr-10">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="ae-hud-tag">{tenure(role)}</span>
            <span className="text-xs text-slate-400">{role.location}</span>
          </div>
          <h2 className="mt-2 font-serif text-3xl text-slate-50">{role.company}</h2>
          <p className="mt-1 text-sm text-sky-300">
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
              <div className="mb-3 flex items-center justify-between border-b border-slate-700/60 pb-2 text-xs text-slate-400">
                <span>{st.period}</span>
                <span>{formatMonths(monthsIn(st.start, st.end, st.months))}</span>
              </div>
              {st.sections.map((sec) => (
                <section key={sec.title} className="mt-5">
                  <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-sky-300">
                    {sec.title}
                  </h3>
                  <ul className="list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-slate-300">
                    {sec.bullets.map((b, i) => (
                      <li key={i}>{formatBullet(b)}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ProjectCardHud({ project, onOpenCaseStudy }) {
  return (
    <article className="ae-glass-card flex flex-col">
      <div className="mb-2 flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.16em] text-slate-400">
        <span>{project.status}</span>
        <span>{project.year}</span>
      </div>
      <h3 className="font-serif text-2xl leading-snug text-slate-50">
        {project.title}
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-300">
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
    </article>
  );
}

export default function DynamicStage({
  activeView,
  spotlight,
  onNavigate,
  onOpenCaseStudy,
  onAskJarvis,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterId, setFilterId] = useState("all");
  const [openRole, setOpenRole] = useState(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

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
    <section className="ae-stage" aria-live="polite">
      <div className="ae-stage-header">
        <button
          type="button"
          onClick={() => onNavigate("hero")}
          className="ae-btn-secondary inline-flex items-center gap-1.5"
        >
          <FiArrowLeft size={13} /> Center 3D Face
        </button>
        <span className="ae-hud-tag">
          <FiZap size={11} />
          {activeView === "spotlight"
            ? "Jarvis Spawned View"
            : activeView.toUpperCase()}
        </span>
      </div>

      {/* SPOTLIGHT: Dynamically spawned by AI tool calls */}
      {activeView === "spotlight" && (
        <div className="space-y-6">
          {spotlightProjects.length > 0 && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-sky-300">
                    Dynamic Tool Output
                  </p>
                  <h2 className="mt-1 font-serif text-3xl text-slate-50">
                    Spawned Project Cards
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("projects")}
                  className="ae-btn-secondary"
                >
                  Browse all {projects.length} projects
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {spotlightProjects.map((p) => (
                  <ProjectCardHud
                    key={p.title}
                    project={p}
                    onOpenCaseStudy={onOpenCaseStudy}
                  />
                ))}
              </div>
            </>
          )}

          {spotlightRole && (
            <div className="ae-glass-panel p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="ae-hud-tag">
                      {spotlightRole.stints[0]?.period}
                    </span>
                    {spotlightRole.stints.some((s) => s.current) && (
                      <span className="ae-now-badge">Now</span>
                    )}
                  </div>
                  <h2 className="mt-2 font-serif text-3xl text-slate-50">
                    {spotlightRole.company}
                  </h2>
                  <p className="text-sm text-sky-300">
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

              <p className="mt-4 text-sm leading-relaxed text-slate-300">
                {spotlightRole.blurb}
              </p>

              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {spotlightRole.headline.map((h) => (
                  <div key={h.label} className="ae-metric-box">
                    <div className="font-serif text-2xl text-sky-300">{h.value}</div>
                    <div className="mt-0.5 text-xs text-slate-400">{h.label}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* EXPERIENCE SUB-PAGE */}
      {activeView === "experience" && (
        <div className="space-y-5">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-sky-300">
              Engineering Timeline
            </p>
            <h2 className="mt-1 font-serif text-3xl text-slate-50">
              Experience ({experience.length} Roles)
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {experience.map((role, idx) => {
              const isCurrent = role.stints.some((s) => s.current);
              return (
                <article key={role.id} className="ae-glass-card flex flex-col">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs tracking-[0.2em] text-slate-400">
                      0{idx + 1} · {tenure(role)}
                    </span>
                    {isCurrent && <span className="ae-now-badge">Now</span>}
                  </div>
                  <h3 className="mt-2 font-serif text-2xl text-slate-50">
                    {role.company}
                  </h3>
                  <p className="text-xs text-sky-300">
                    {role.role} · {role.stints[0]?.period}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-slate-300">
                    {role.blurb}
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    {role.headline.slice(0, 2).map((h) => (
                      <div key={h.label} className="ae-metric-box">
                        <div className="font-serif text-xl text-sky-300">
                          {h.value}
                        </div>
                        <div className="text-[11px] text-slate-400">{h.label}</div>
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
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* PROJECTS SUB-PAGE */}
      {activeView === "projects" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-sky-300">
                Engineering Archive
              </p>
              <h2 className="mt-1 font-serif text-3xl text-slate-50">
                Projects ({filteredProjects.length})
              </h2>
            </div>

            <div className="relative w-full sm:w-64">
              <FiSearch
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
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
            {filteredProjects.map((p) => (
              <ProjectCardHud
                key={p.title}
                project={p}
                onOpenCaseStudy={onOpenCaseStudy}
              />
            ))}
          </div>
        </div>
      )}

      {/* RESUME SUB-PAGE */}
      {activeView === "resume" && (
        <div className="ae-glass-panel p-5 sm:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-sky-300">
                December 2026
              </p>
              <h2 className="font-serif text-3xl text-slate-50">Resume</h2>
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
          <div className="overflow-hidden rounded-xl border border-slate-700/60 bg-slate-950/60 p-3">
            <Suspense
              fallback={
                <div className="py-12 text-center text-sm text-slate-400">
                  Rendering resume PDF…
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
        <div className="space-y-5">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-sky-300">
              Click any skill to ask Jarvis
            </p>
            <h2 className="mt-1 font-serif text-3xl text-slate-50">
              Engineering Toolkit
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {PROFILE.skillGroups.map((grp) => (
              <div key={grp.group} className="ae-glass-card">
                <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-300">
                  {grp.group}
                </h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {grp.items.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => onAskJarvis(`Where have you used ${item}?`)}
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
        <div className="ae-glass-panel p-6 sm:p-8">
          <p className="text-xs uppercase tracking-[0.2em] text-sky-300">
            San Francisco, CA
          </p>
          <h2 className="mt-1 font-serif text-3xl text-slate-50">
            Connect with Rahman
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            Always glad to talk about AI engineering, distributed systems, or
            full-stack product architecture.
          </p>

          <div className="mt-6 space-y-3">
            <div className="ae-contact-row">
              <div className="flex items-center gap-3">
                <FaEnvelope className="text-sky-300" />
                <div>
                  <div className="text-xs uppercase tracking-wider text-slate-400">
                    Email
                  </div>
                  <a
                    href={`mailto:${PROFILE.email}`}
                    className="text-sm text-slate-100 hover:text-sky-300"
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
              className="ae-contact-row hover:border-sky-400/50"
            >
              <div className="flex items-center gap-3">
                <FaLinkedin className="text-sky-300" />
                <div>
                  <div className="text-xs uppercase tracking-wider text-slate-400">
                    LinkedIn
                  </div>
                  <div className="text-sm text-slate-100">/in/rahman-hussain</div>
                </div>
              </div>
              <FiExternalLink size={14} className="text-slate-400" />
            </a>

            <a
              href={PROFILE.github}
              target="_blank"
              rel="noopener noreferrer"
              className="ae-contact-row hover:border-sky-400/50"
            >
              <div className="flex items-center gap-3">
                <FaGithub className="text-sky-300" />
                <div>
                  <div className="text-xs uppercase tracking-wider text-slate-400">
                    GitHub
                  </div>
                  <div className="text-sm text-slate-100">/arhs02</div>
                </div>
              </div>
              <FiExternalLink size={14} className="text-slate-400" />
            </a>
          </div>
        </div>
      )}

      <ExperienceDetailModal
        role={openRole}
        onClose={() => setOpenRole(null)}
      />
    </section>
  );
}
