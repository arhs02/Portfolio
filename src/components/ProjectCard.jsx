import { useState } from "react";
import ResponsiveImage from "./ResponsiveImage.jsx";
import { FaGithub } from "react-icons/fa";
import { FiExternalLink } from "react-icons/fi";

function ProjectCard({ project, index, onOpenCaseStudy }) {
  const {
    title,
    description,
    tech = [],
    image,
    demoLink,
    repoLink,
    status,
    year,
  } = project;

  // Remote images rot. A dead URL should fall back to the hatch pattern, not
  // dump alt text across the card header.
  const [imageBroken, setImageBroken] = useState(false);
  const showImage = image && !imageBroken;

  const idx = String(index + 1).padStart(2, "0");

  return (
    <article className="veil veil-lift flex flex-col text-left overflow-hidden">
      {/* Banner */}
      <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-[var(--line)] bg-white/[0.03]">
        {showImage ? (
          <ResponsiveImage
            src={image}
            alt=""
            className="h-full w-full object-cover"
            widths={[320, 480, 640, 768]}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            loading="lazy"
            decoding="async"
            onError={() => setImageBroken(true)}
          />
        ) : (
          /* No image: bespoke architectural typographic cover instead of blank hatches. */
          <div
            className="relative flex h-full w-full flex-col justify-between overflow-hidden p-5"
            style={{
              background:
                "radial-gradient(circle at 82% 20%, rgba(226, 184, 120, 0.14), transparent 58%), linear-gradient(155deg, rgba(16, 24, 36, 0.96) 0%, rgba(8, 12, 19, 0.98) 100%)",
            }}
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-25"
              style={{
                backgroundImage:
                  "linear-gradient(to right, rgba(244,241,234,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(244,241,234,0.12) 1px, transparent 1px)",
                backgroundSize: "28px 28px",
              }}
            />
            <div className="relative z-10 flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#e2b878]/90">
                {status || "Project"}
              </span>
              {year && (
                <span className="rounded-full border border-white/15 bg-black/30 px-2.5 py-0.5 font-mono text-[10px] text-stone-300">
                  {year}
                </span>
              )}
            </div>
            <div className="relative z-10 flex items-end justify-between gap-3">
              <span className="display text-4xl leading-none text-stone-100/85">
                {idx}
              </span>
              <div className="flex flex-wrap justify-end gap-1.5">
                {tech.slice(0, 3).map((t) => (
                  <span
                    key={t}
                    className="rounded border border-white/15 bg-white/[0.06] px-2 py-0.5 font-mono text-[9.5px] tracking-wide text-stone-200"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col p-5">
        <div
          className="mb-3 flex items-baseline justify-between gap-3 mark"
          style={{ letterSpacing: "0.18em" }}
        >
          <span>{idx}</span>
          <span className="truncate">
            {status}
            {year ? ` \u00b7 ${year}` : ""}
          </span>
        </div>
        <h3 className="display mb-2 text-2xl leading-tight text-[var(--ink)]">
          {title}
        </h3>
        <p className="mb-4 text-sm leading-relaxed text-[var(--ink-dim)]">
          {description}
        </p>

        <div className="mb-5 flex flex-wrap gap-1.5">
          {tech.map((t) => (
            <span
              key={t}
              className="rounded-md border border-[var(--line)] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] tracking-wide text-[var(--ink-dim)]"
            >
              {t}
            </span>
          ))}
        </div>

        <div className="mt-auto flex items-center gap-2">
          {onOpenCaseStudy && (
            <button
              type="button"
              onClick={onOpenCaseStudy}
              className="btn-line px-3 py-1.5 text-[11px]"
            >
              Case study
            </button>
          )}
          {demoLink && demoLink !== "#" && (
            <a
              href={demoLink}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-line inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px]"
            >
              <FiExternalLink size={12} /> Demo
            </a>
          )}
          {repoLink && repoLink !== "#" && (
            <a
              href={repoLink}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-line inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px]"
              aria-label={`${title} source on GitHub`}
            >
              <FaGithub size={12} /> Code
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

export default ProjectCard;
