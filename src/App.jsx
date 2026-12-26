import { useState, lazy, Suspense } from "react";
import ModeGate, { resolveInitialMode } from "./components/ModeGate.jsx";
import experience from "./data/experience.js";
import projects from "./data/projects.js";
import resumePdf from "./data/Resume.pdf";
import AlterEgoApp from "./components/alterego/AlterEgoApp.jsx";

const ResumeSectionLazy = lazy(() => import("./components/ResumeSection.jsx"));

const MODE_STORAGE_KEY = "portfolio_mode_v1";

const SKILL_GROUPS = [
  {
    label: "Languages",
    items: "Python, TypeScript, JavaScript, Java, C++, C, Rust, SQL",
  },
  {
    label: "Backend & Data",
    items:
      "FastAPI, Node.js, Spring Boot, Express 5, PostgreSQL, Supabase, MySQL, SQLite, Redis, Kafka, Neo4j",
  },
  {
    label: "Frontend & Mobile",
    items:
      "React, React Native, Expo, Angular, Tailwind CSS, Three.js, WebSockets",
  },
  {
    label: "ML & Infrastructure",
    items:
      "PyTorch, LangChain, LangGraph, FAISS, CLIP, Whisper, Docker, AWS, GitHub Actions, Sentry, pytest",
  },
];

function readStoredMode() {
  try {
    return sessionStorage.getItem(MODE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredMode(nextMode) {
  try {
    if (nextMode === "ai" || nextMode === "plain") {
      sessionStorage.setItem(MODE_STORAGE_KEY, nextMode);
    } else {
      sessionStorage.removeItem(MODE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

/* Formats **bold**, *italic*, and `code` tokens from experience.js without
   dangerouslySetInnerHTML so plain text reads cleanly with zero raw markdown. */
function renderInlineMarkdown(text) {
  if (!text) return null;
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={i}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return <code key={i}>{part.slice(1, -1)}</code>;
    }
    return part;
  });
}

function App() {
  const [mode, setMode] = useState(() =>
    resolveInitialMode(
      typeof window !== "undefined" ? window.location.search : "",
      readStoredMode(),
    ),
  );

  const selectMode = (nextMode) => {
    writeStoredMode(nextMode);
    setMode(nextMode);
  };

  if (mode === "gate") {
    return (
      <ModeGate
        onChooseAi={() => selectMode("ai")}
        onChoosePlain={() => selectMode("plain")}
      />
    );
  }

  if (mode === "ai") {
    return <AlterEgoApp onSwitchToClassic={() => selectMode("plain")} />;
  }

  return (
    <ClassicApp
      onSwitchToAlterEgo={() => selectMode("ai")}
      onOpenGate={() => selectMode("gate")}
    />
  );
}

function ClassicApp({ onSwitchToAlterEgo, onOpenGate }) {
  const [showAllProjects, setShowAllProjects] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  const visibleProjects = showAllProjects ? projects : projects.slice(0, 6);

  return (
    <div className="plain-site" data-mode="plain">
      <div className="plain-wrap">
        <nav className="plain-nav" aria-label="Primary">
          <div className="plain-nav-links">
            <a href="#experience">Experience</a>
            <a href="#projects">Projects</a>
            <a href="#education">Education</a>
            <a href="#resume">Resume</a>
          </div>
          <div className="plain-nav-modes">
            <button
              type="button"
              className="plain-text-btn"
              onClick={onSwitchToAlterEgo}
            >
              3D AI version
            </button>
            <button
              type="button"
              className="plain-text-btn"
              onClick={onOpenGate}
            >
              Split view
            </button>
          </div>
        </nav>

        <header className="plain-header">
          <h1>Abdul Rahman Hussain Siddique</h1>
          <p className="plain-bio">
            Software engineer in San Francisco. I work full stack at Blovo
            Animal Health across React Native, FastAPI, and Supabase. I finished
            my MS in Computer Science at the University at Buffalo (May 2026),
            where I also worked as a research aide on log anomaly detection.
          </p>
          <div className="plain-links">
            <a href="mailto:arahmanhs02@gmail.com">arahmanhs02@gmail.com</a>
            <a
              href="https://github.com/arhs02"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
            </a>
            <a
              href="https://linkedin.com/in/rahman-hussain"
              target="_blank"
              rel="noopener noreferrer"
            >
              LinkedIn
            </a>
            <a href={resumePdf} target="_blank" rel="noopener noreferrer">
              Resume (PDF)
            </a>
          </div>
        </header>

        <main>
          <section id="experience" className="plain-section">
            <h2>Experience</h2>
            <div className="plain-list-stack">
              {experience.map((role) => {
                const stint = role.stints[0];
                const primarySection =
                  stint?.sections.find((s) => s.title === "At a glance") ||
                  stint?.sections[0];
                const extraSections = stint
                  ? stint.sections.filter((s) => s !== primarySection)
                  : [];

                return (
                  <article key={role.id} className="plain-item">
                    <div className="plain-row-head">
                      <div>
                        <strong>{role.company}</strong>{" "}
                        <span className="plain-muted">({role.role})</span>
                      </div>
                      <span className="plain-date">{stint?.period}</span>
                    </div>

                    {primarySection && (
                      <ul className="plain-bullets">
                        {primarySection.bullets.map((b, i) => (
                          <li key={i}>{renderInlineMarkdown(b)}</li>
                        ))}
                      </ul>
                    )}

                    {extraSections.length > 0 && (
                      <details className="plain-details">
                        <summary>More details</summary>
                        <div className="plain-details-body">
                          {extraSections.map((sec) => (
                            <div key={sec.title} className="plain-subsec">
                              <h3>{sec.title}</h3>
                              <ul className="plain-bullets">
                                {sec.bullets.map((b, i) => (
                                  <li key={i}>{renderInlineMarkdown(b)}</li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          <section id="projects" className="plain-section">
            <h2>Projects</h2>
            <div className="plain-list-stack">
              {visibleProjects.map((project) => {
                const hasLive =
                  project.demoLink && project.demoLink !== "#";
                const hasRepo =
                  project.repoLink && project.repoLink !== "#";

                return (
                  <article key={project.title} className="plain-project">
                    <div className="plain-row-head">
                      <div>
                        <strong>{project.title}</strong>{" "}
                        <span className="plain-muted">({project.year})</span>
                      </div>
                      {(hasLive || hasRepo) && (
                        <div className="plain-project-links">
                          {hasLive && (
                            <a
                              href={project.demoLink}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Live
                            </a>
                          )}
                          {hasRepo && (
                            <a
                              href={project.repoLink}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              GitHub
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    <p className="plain-desc">{project.description}</p>

                    {project.tech && project.tech.length > 0 && (
                      <p className="plain-tech">{project.tech.join(", ")}</p>
                    )}

                    {project.caseStudy && (
                      <details className="plain-details">
                        <summary>Notes</summary>
                        <div className="plain-details-body">
                          {project.caseStudy.problem && (
                            <div className="plain-subsec">
                              <h3>Problem</h3>
                              <p>{project.caseStudy.problem}</p>
                            </div>
                          )}
                          {project.caseStudy.approach && (
                            <div className="plain-subsec">
                              <h3>Approach</h3>
                              {project.caseStudy.approach
                                .split("\n\n")
                                .map((para, i) => (
                                  <p key={i}>{renderInlineMarkdown(para)}</p>
                                ))}
                            </div>
                          )}
                          {project.caseStudy.results?.length > 0 && (
                            <div className="plain-subsec">
                              <h3>Results</h3>
                              <ul className="plain-bullets">
                                {project.caseStudy.results.map((r, i) => (
                                  <li key={i}>{renderInlineMarkdown(r)}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </details>
                    )}
                  </article>
                );
              })}
            </div>

            {projects.length > 6 && (
              <div className="plain-more-wrap">
                <button
                  type="button"
                  className="plain-text-btn"
                  onClick={() => setShowAllProjects((v) => !v)}
                >
                  {showAllProjects
                    ? "Show fewer"
                    : `Show all ${projects.length} projects`}
                </button>
              </div>
            )}
          </section>

          <section id="education" className="plain-section">
            <h2>Education</h2>
            <div className="plain-list-stack plain-compact-stack">
              <div className="plain-row-head">
                <div>
                  <strong>University at Buffalo, SUNY</strong>{" "}
                  <span className="plain-muted">
                    — MS, Computer Science and Engineering
                  </span>
                </div>
                <span className="plain-date">May 2026</span>
              </div>
              <div className="plain-row-head">
                <div>
                  <strong>Osmania University</strong>{" "}
                  <span className="plain-muted">
                    — BE, Information Technology
                  </span>
                </div>
                <span className="plain-date">Jun 2024</span>
              </div>
            </div>

            <h2 className="plain-h2-spaced">Skills</h2>
            <div className="plain-skills">
              {SKILL_GROUPS.map((group) => (
                <p key={group.label}>
                  <strong>{group.label}:</strong> {group.items}
                </p>
              ))}
            </div>
          </section>

          <section id="resume" className="plain-section">
            <h2>Resume</h2>
            <div className="plain-links">
              <a href={resumePdf} download="Rahman_Hussain_Resume.pdf">
                Download PDF
              </a>
              <a href={resumePdf} target="_blank" rel="noopener noreferrer">
                Open in new tab
              </a>
              <button
                type="button"
                className="plain-text-btn"
                onClick={() => setShowPdfPreview((v) => !v)}
              >
                {showPdfPreview ? "Hide PDF preview" : "Preview PDF inline"}
              </button>
            </div>
            {showPdfPreview && (
              <div className="plain-pdf-preview">
                <Suspense fallback={<p className="plain-muted">Loading PDF...</p>}>
                  <ResumeSectionLazy pdfUrl={resumePdf} showTitle={false} />
                </Suspense>
              </div>
            )}
          </section>
        </main>

        <footer className="plain-footer">
          <div className="plain-footer-links">
            <a href="mailto:arahmanhs02@gmail.com">arahmanhs02@gmail.com</a>
            <a
              href="https://github.com/arhs02"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
            </a>
            <a
              href="https://linkedin.com/in/rahman-hussain"
              target="_blank"
              rel="noopener noreferrer"
            >
              LinkedIn
            </a>
          </div>
          <div className="plain-footer-modes">
            <button
              type="button"
              className="plain-text-btn"
              onClick={onSwitchToAlterEgo}
            >
              Switch to 3D AI version
            </button>
            <button
              type="button"
              className="plain-text-btn"
              onClick={onOpenGate}
            >
              Split view
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default App;
