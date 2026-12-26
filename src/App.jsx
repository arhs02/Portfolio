import {
  useState,
  useEffect,
  useRef,
  useMemo,
  lazy,
  Suspense,
} from "react";
import { FaGithub, FaLinkedin, FaEnvelope } from "react-icons/fa";
import ModeGate, { resolveInitialMode } from "./components/ModeGate.jsx";
const ProjectCardLazy = lazy(() => import("./components/ProjectCard.jsx"));
const CaseStudyLazy = lazy(() => import("./components/CaseStudy.jsx"));
const ResumeSectionLazy = lazy(() => import("./components/ResumeSection.jsx"));
const ExperienceSectionLazy = lazy(
  () => import("./components/ExperienceSection.jsx"),
);
import projects from "./data/projects.js";
import resumePdf from "./data/Resume.pdf";
import AlterEgoApp from "./components/alterego/AlterEgoApp.jsx";

const SECTIONS = [
  { id: "home", label: "Home", num: "01" },
  { id: "about", label: "About", num: "02" },
  { id: "experience", label: "Experience", num: "03" },
  { id: "resume", label: "Resume", num: "04" },
  { id: "projects", label: "Projects", num: "05" },
  { id: "contact", label: "Contact", num: "06" },
];

const MODE_STORAGE_KEY = "portfolio_mode_v1";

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
  const sections = useMemo(() => SECTIONS, []);

  const [activeSection, setActiveSection] = useState("home");
  const [openCaseStudy, setOpenCaseStudy] = useState(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [prefersReduced, setPrefersReduced] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  const mountedSectionsRef = useRef(new Set(["home"]));
  const isNarrowAtMountRef = useRef(
    typeof window !== "undefined" ? window.innerWidth <= 768 : false,
  );
  const [, forceRerender] = useState(0);

  useEffect(() => {
    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqMobile = window.matchMedia("(max-width: 768px)");
    const update = () => {
      setPrefersReduced(mqReduced.matches);
      setIsMobile(mqMobile.matches);
    };
    update();
    mqReduced.addEventListener("change", update);
    mqMobile.addEventListener("change", update);
    return () => {
      mqReduced.removeEventListener("change", update);
      mqMobile.removeEventListener("change", update);
    };
  }, []);

  /* Drives both nav highlighting and which sections have mounted their
     content. Deliberately NOT an IntersectionObserver: mounting used to hang
     off one, so any environment where IO was delayed, throttled or measured a
     degenerate root left the whole page blank below the hero — sections
     present in the DOM with zero content in them. Highlighting is allowed to
     degrade; content is not. */
  useEffect(() => {
    const mountedRef = mountedSectionsRef;

    const mountAll = () => {
      let changed = false;
      for (const s of sections) {
        if (!mountedRef.current.has(s.id)) {
          mountedRef.current.add(s.id);
          changed = true;
        }
      }
      if (changed) forceRerender((n) => n + 1);
    };

    const evaluate = () => {
      const vh = window.innerHeight || document.documentElement.clientHeight;

      // Can't measure the viewport, so we can't reason about what's near it.
      // Render everything rather than risk showing nothing.
      if (!vh) {
        mountAll();
        return;
      }

      let changed = false;
      let nearest = null;
      let nearestDist = Infinity;

      for (const s of sections) {
        const el = document.getElementById(s.id);
        if (!el) continue;
        const r = el.getBoundingClientRect();

        // Mount anything within about a viewport of the fold, so content is
        // ready before it is scrolled into view.
        if (r.top < vh * 1.5 && r.bottom > -vh * 0.5) {
          if (!mountedRef.current.has(s.id)) {
            mountedRef.current.add(s.id);
            changed = true;
          }
        }

        if (r.top < vh && r.bottom > 0) {
          const d = Math.abs((r.top + r.bottom) / 2 - vh / 2);
          if (d < nearestDist) {
            nearestDist = d;
            nearest = s.id;
          }
        }
      }

      if (nearest) setActiveSection(nearest);
      if (changed) forceRerender((n) => n + 1);
    };

    // Throttled on a timestamp rather than requestAnimationFrame. rAF stalls
    // whenever the page is throttled or offscreen, and that stall is exactly
    // what left sections empty before — the same failure the old
    // framer-motion reveal had. Six getBoundingClientRect reads at 10Hz is
    // not worth a dependency that can stop firing.
    let last = 0;
    let trailing = 0;
    const THROTTLE = 100;

    const onScroll = () => {
      const now = performance.now();
      const since = now - last;
      if (since >= THROTTLE) {
        last = now;
        evaluate();
      } else if (!trailing) {
        trailing = setTimeout(() => {
          trailing = 0;
          last = performance.now();
          evaluate();
        }, THROTTLE - since);
      }
    };

    evaluate();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    // Heartbeat, so the page converges even if scroll events never arrive.
    // Retires itself once everything is mounted, so it costs nothing on a
    // healthy page after the first scroll-through.
    const heartbeat = setInterval(() => {
      if (mountedRef.current.size >= sections.length) {
        clearInterval(heartbeat);
        return;
      }
      evaluate();
    }, 1500);

    // Last resort: if measurement is broken rather than merely slow, a slower
    // page beats an empty one.
    const failsafe = setTimeout(() => {
      if (mountedRef.current.size <= 1) mountAll();
    }, 4000);

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      clearTimeout(trailing);
      clearInterval(heartbeat);
      clearTimeout(failsafe);
    };
  }, [sections]);

  /* Drives the hero fade: the nimbus and copy drift off and dissolve as the
     landing scrolls away. One custom-property write per event — no throttle
     because the write is trivial, and deliberately not rAF. */
  useEffect(() => {
    const root = document.documentElement;
    let last = -1;
    const apply = () => {
      const vh = window.innerHeight || root.clientHeight || 1;
      const p = Math.min(Math.max(window.scrollY / (vh * 0.62), 0), 1);
      const fade = 1 - p;
      if (fade === last) return;
      last = fade;
      root.style.setProperty("--hero-fade", String(fade));
    };
    apply();
    window.addEventListener("scroll", apply, { passive: true });
    window.addEventListener("resize", apply, { passive: true });

    // Scroll events get dropped or coalesced in some environments, which
    // leaves the hero frozen half-faded. apply() early-returns when nothing
    // changed, so a settled page does one scrollY read per tick.
    const heartbeat = setInterval(apply, 200);

    return () => {
      window.removeEventListener("scroll", apply);
      window.removeEventListener("resize", apply);
      clearInterval(heartbeat);
    };
  }, []);

  const scrollToSection = (id) => {
    const element = document.getElementById(id);
    if (!element) return;
    element.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "start",
    });
  };

  const navHidden = activeSection === "home";

  return (
    <div className="relative min-h-screen">
      {/* True zero-WebGL architectural backdrop */}
      <div className="plain-backdrop" aria-hidden="true" />

      <div className="relative z-20">
        {sections.map((section) => (
          <Section
            key={section.id}
            id={section.id}
            bare={section.id === "home" || section.id === "experience"}
          >
            {(section.id === "projects" ||
              isMobile ||
              isNarrowAtMountRef.current ||
              mountedSectionsRef.current.has(section.id) ||
              section.id === "home") && (
              <>
                {section.id === "home" && (
                  <Home onScrollDown={() => scrollToSection("about")} />
                )}

                {section.id === "about" && (
                  <Panel num={section.num} label={section.label}>
                    <About />
                  </Panel>
                )}

                {section.id === "experience" && (
                  <Suspense fallback={<Loading />}>
                    <ExperienceSectionLazy />
                  </Suspense>
                )}

                {section.id === "resume" && (
                  <Panel num={section.num} label={section.label} wide>
                    <Suspense fallback={<Loading />}>
                      <ResumeSectionLazy pdfUrl={resumePdf} showTitle={false} />
                    </Suspense>
                  </Panel>
                )}

                {section.id === "projects" && (
                  <Panel num={section.num} label={section.label} wide>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      <Suspense fallback={<Loading />}>
                        {projects.map((p, i) => (
                          <ProjectCardLazy
                            key={p.title}
                            project={p}
                            index={i}
                            onOpenCaseStudy={() => setOpenCaseStudy(p)}
                          />
                        ))}
                      </Suspense>
                    </div>
                  </Panel>
                )}

                {section.id === "contact" && (
                  <Panel num={section.num} label={section.label}>
                    <Contact />
                  </Panel>
                )}
              </>
            )}
          </Section>
        ))}
      </div>

      {/* Desktop nav */}
      {/* Kept off the landing so the first screen is scene and nothing else. */}
      {/* Kept off the landing so the first screen is scene and nothing else.
          Hiding it with opacity alone left the buttons in the tab order, so
          keyboard users could focus invisible controls — and aria-hidden over
          focusable children is its own violation. `inert` removes them from
          focus, pointer events and the a11y tree together; tabIndex is the
          fallback for browsers without it. */}
      <nav
        className="nav-rail hidden sm:flex fixed right-9 top-1/2 -translate-y-1/2 flex-col gap-6 z-30"
        data-hidden={navHidden}
        inert={navHidden}
      >
        {sections.map((section) => (
          <button
            key={section.id}
            onClick={() => scrollToSection(section.id)}
            data-active={activeSection === section.id}
            className="nav-dot"
            title={section.label}
            tabIndex={navHidden ? -1 : 0}
          >
            <span className="nav-label">{section.label}</span>
          </button>
        ))}
      </nav>

      {/* Mobile nav */}
      <button
        onClick={() => setMobileNavOpen((v) => !v)}
        className="sm:hidden fixed bottom-5 right-5 z-40 veil px-4 py-2.5 text-[11px] tracking-[0.2em] uppercase text-[var(--ink)]"
      >
        {mobileNavOpen ? "Close" : "Menu"}
      </button>
      {mobileNavOpen && (
        <div
          className="sm:hidden fixed bottom-20 right-5 z-40 w-[min(88vw,300px)] veil p-5"
          role="dialog"
          aria-label="Sections"
        >
          <div className="flex flex-col gap-4">
            {sections.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  setMobileNavOpen(false);
                  scrollToSection(s.id);
                }}
                className="flex items-baseline gap-3 text-left"
              >
                <span className="mark" style={{ letterSpacing: "0.2em" }}>
                  {s.num}
                </span>
                <span
                  className="display text-2xl"
                  style={{
                    color:
                      activeSection === s.id ? "var(--accent)" : "var(--ink)",
                  }}
                >
                  {s.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="fixed left-5 bottom-5 z-40 flex items-center gap-2">
        <button
          type="button"
          onClick={onSwitchToAlterEgo}
          className="rounded-full border border-white/15 bg-[#0a1018]/90 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.16em] text-stone-100 transition-colors hover:border-[#e2b878]/50 hover:text-[#e2b878]"
        >
          AI Experience
        </button>
        <button
          type="button"
          onClick={onOpenGate}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0a1018]/90 px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-stone-300 transition-colors hover:border-[#e2b878]/50 hover:text-[#e2b878]"
        >
          Split View
        </button>
      </div>

      <Suspense fallback={null}>
        <CaseStudyLazy
          project={openCaseStudy}
          onClose={() => setOpenCaseStudy(null)}
          theme="dark"
        />
      </Suspense>
    </div>
  );
}

/* ============================================================
   Chrome
   ============================================================ */

function Loading() {
  return <div className="mark py-16 text-center">Loading</div>;
}

/* Every section except the hero sits on a paper veil so text stays
   readable over whatever the sky happens to be doing behind it. */
function Panel({ num, label, wide, children }) {
  return (
    <div className={`mx-auto w-full ${wide ? "max-w-6xl" : "max-w-3xl"}`}>
      <div className="veil px-6 py-10 sm:px-12 sm:py-14">
        <div className="stagger">
          <div className="mb-10 flex items-baseline gap-4">
            <span className="mark">{num}</span>
            <span className="hairline flex-1" />
            <span className="display text-3xl sm:text-4xl text-[var(--ink)]">
              {label}
            </span>
          </div>
          <div>{children}</div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Hero
   ============================================================ */

function Home({ onScrollDown }) {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center text-center animate-fade-in">
      {/* The scene puts the waterline around mid-height; copy sits cleanly above it. */}
      <div className="hero-copy w-full px-6 pt-[9vh] sm:px-28">
        <p
          className="font-mono mb-6 text-[10px] sm:text-[11px] text-[#e2b878]"
          style={{ letterSpacing: "0.34em", textTransform: "uppercase" }}
        >
          Software &amp; AI Engineer · San Francisco
        </p>

        <h1 className="display on-sky text-[clamp(2.6rem,7.5vw,6.5rem)]">
          Abdul Rahman
          <br />
          <span className="display-em text-[#e2b878]">Hussain Siddique</span>
        </h1>

        <p className="hero-tagline">
          I build systems that carry real traffic — order pipelines, telehealth
          platforms, and log anomaly detection that stays up when it matters.
        </p>
      </div>

      <button
        onClick={onScrollDown}
        className="drift hero-fade-el absolute bottom-12 flex flex-col items-center gap-3"
        aria-label="Scroll to about"
      >
        <span
          className="on-sky-dim text-[9px]"
          style={{ letterSpacing: "0.4em", textTransform: "uppercase" }}
        >
          Scroll
        </span>
        <span className="block h-10 w-px bg-white/50" />
      </button>
    </div>
  );
}

/* ============================================================
   Sections
   ============================================================ */

function About() {
  return (
    <div className="space-y-12">
      <p className="display text-xl sm:text-2xl leading-snug text-[var(--ink)]">
        Software engineer with an MS in Computer Science and Engineering from
        UB SUNY. Currently a Full Stack Engineer at Blovo Animal Health, owning
        launch stability across React Native, FastAPI, and Supabase. Previously a
        research aide at the SUNY Research Foundation designing a two-tier log
        anomaly detector on small language models — work continued as L-GRIP —
        shipped a urology telehealth platform with an LLM + RAG diagnosis-assist
        tool at Youro, and owned the order and payments system at Goodz, a
        340-vendor marketplace.
      </p>

      <div>
        <h3 className="mark mb-5">Toolkit</h3>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-[var(--ink-dim)]">
          {[
            "Python",
            "PyTorch",
            "Node.js",
            "FastAPI",
            "Spring Boot",
            "PostgreSQL",
            "Supabase",
            "Redis",
            "Kafka",
            "Docker",
            "React / React Native",
            "Expo",
            "TypeScript",
            "LangChain / RAG",
            "FAISS",
            "AWS",
            "Neo4j",
            "Sentry",
            "pytest",
          ].map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mark mb-5">Education</h3>
        <ul className="space-y-4 text-sm text-[var(--ink-dim)]">
          <li className="flex flex-wrap items-baseline justify-between gap-2">
            <span>
              <span className="text-[var(--ink)]">
                University at Buffalo, SUNY
              </span>{" "}
              — MS, Computer Science and Engineering
            </span>
            <span className="mark">May 2026</span>
          </li>
          <li className="flex flex-wrap items-baseline justify-between gap-2">
            <span>
              <span className="text-[var(--ink)]">Osmania University</span> —
              BE, Information Technology
            </span>
            <span className="mark">Jun 2024</span>
          </li>
        </ul>
      </div>

      <div className="flex flex-wrap gap-3">
        <a href={resumePdf} className="btn-solid px-5 py-2.5">
          Resume
        </a>
        <a href="mailto:arahmanhs02@gmail.com" className="btn-line px-5 py-2.5">
          Email
        </a>
        <a
          href="https://github.com/arhs02"
          target="_blank"
          rel="noopener noreferrer"
          className="btn-line px-5 py-2.5"
        >
          GitHub
        </a>
      </div>
    </div>
  );
}

function Contact() {
  const links = [
    {
      href: "mailto:arahmanhs02@gmail.com",
      Icon: FaEnvelope,
      label: "Email",
      sub: "arahmanhs02@gmail.com",
    },
    {
      href: "https://linkedin.com/in/rahman-hussain",
      Icon: FaLinkedin,
      label: "LinkedIn",
      sub: "/in/rahman-hussain",
    },
    {
      href: "https://github.com/arhs02",
      Icon: FaGithub,
      label: "GitHub",
      sub: "/arhs02",
    },
  ];

  return (
    <div>
      <p className="display text-2xl sm:text-3xl mb-10 text-[var(--ink)]">
        Always glad to talk about{" "}
        <span className="display-em">systems</span>
        <span>, or anything you are building.</span>
      </p>
      <div className="divide-y" style={{ borderColor: "var(--line)" }}>
        {links.map(({ href, Icon, label, sub }) => (
          <a
            key={label}
            href={href}
            target={href.startsWith("mailto") ? undefined : "_blank"}
            rel="noopener noreferrer"
            className="group flex items-center gap-5 py-5"
            style={{ borderTop: "1px solid var(--line)" }}
          >
            <Icon
              size={16}
              className="shrink-0 text-[var(--ink-faint)] transition-colors group-hover:text-[var(--accent)]"
            />
            <span className="display text-2xl text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]">
              {label}
            </span>
            <span className="ml-auto text-xs text-[var(--ink-faint)]">
              {sub}
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   Section wrapper
   ============================================================ */

function Section({ id, children, bare }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Whatever happens with the observer, this section becomes visible.
    const failsafe = setTimeout(() => {
      el.setAttribute("data-inview", "true");
    }, 2500);

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.setAttribute("data-inview", "true");
          observer.disconnect();
          clearTimeout(failsafe);
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      clearTimeout(failsafe);
    };
  }, []);

  return (
    <section
      ref={ref}
      id={id}
      className={
        bare
          ? "reveal min-h-screen"
          : "reveal min-h-screen flex items-center px-5 sm:pl-10 sm:pr-24 lg:pl-20 lg:pr-28 py-28"
      }
      data-inview={bare ? "true" : undefined}
    >
      {children}
    </section>
  );
}

export default App;
