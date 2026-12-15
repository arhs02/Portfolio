import experience from "../data/experience.js";
import projects from "../data/projects.js";

export function projectCheckpointId(title) {
  return `proj-${String(title || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")}`;
}

const CUSTOM_PROJECT_NARRATIONS = {
  "proj-dualwield":
    "DualWield is my multi-model review CLI. Claude and Gemini answer blind, then cross-check anonymized drafts so neither model can play favorites — and reviewed inputs are sandboxed as hostile.",
  "proj-l-grip":
    "L-GRIP fuses three small LoRA models into a fast log filter that beat a fine-tuned 70B model on HDFS logs at roughly 4.5x the speed, fed by a synced dual-path Kafka pipeline into Neo4j.",
  "proj-immersestate":
    "ImmersEstate combines a Three.js diorama studio and first-person walkthrough with a 4-wall Gemini doorway detector, backed by Express 5 and PostgreSQL live on Vercel.",
  "proj-pantry":
    "Pantry is a clean Expo and TypeScript app backed by Supabase Row Level Security, an Edge Function for account deletion, and Sentry crash monitoring.",
  "proj-image-indexing-semantic-search":
    "For this UB research archive, we kept everything CPU-only by pre-filtering InsightFace and object tags in SQLite before running CLIP and FAISS vector search.",
  "proj-offline-trend-analyst":
    "Offline Trend Analyst runs a full ArXiv and web research loop locally through LangGraph and Ollama so sensitive queries never leave the machine.",
};

const EXPERIENCE_NARRATIONS = {
  "exp-blovo":
    "At Blovo Animal Health, I own launch stability across React Native, FastAPI, and Supabase — running a pre-launch audit that caught 18 issues and aligning record counts across three screens.",
  "exp-suny":
    "At SUNY Research Foundation, I built a two-tier log anomaly pipeline where small LoRA models triage 64% of a million-plus logs before anything escalates to a 70B judge.",
  "exp-youro":
    "At Youro, I owned the patient-facing React and React Native apps from wireframes to beta in four months, and built a hybrid RAG diagnosis-assist service reaching 85% top-3 recall.",
  "exp-goodz":
    "At Goodz, I owned the Node.js and PostgreSQL order and payments state machine for 340 vendors, led the PHP-to-Angular migration, and built a 10,000-row virtual-scroll catalog grid.",
};

function buildCheckpointsMap() {
  const map = new Map();

  map.set("hero", {
    id: "hero",
    kind: "section",
    title: "Overview",
    view: "hero",
    entityId: null,
    narration:
      "Welcome in. I'm Rahman — scroll or jump to any section, and I'll walk you through what I've built, or ask me anything out loud.",
    summary: "Portfolio overview — Abdul Rahman Hussain Siddique, Full Stack & AI Engineer in San Francisco.",
  });

  map.set("section-experience", {
    id: "section-experience",
    kind: "section",
    title: "Experience",
    view: "experience",
    entityId: null,
    narration:
      "Here's my engineering timeline — from launch stability at Blovo Animal Health to ML telemetry at SUNY and telehealth at Youro.",
    summary: "Four engineering roles across Blovo Animal Health, SUNY Research Foundation, Youro, and Goodz.",
  });

  map.set("section-projects", {
    id: "section-projects",
    kind: "section",
    title: "Projects",
    view: "projects",
    entityId: null,
    narration:
      "This archive holds 29 builds across AI agents, ML systems, 3D web experiences, and mobile apps. Pause on any card or open its case study.",
    summary: "29 engineering projects including DualWield, L-GRIP, ImmersEstate, and Pantry.",
  });

  map.set("section-resume", {
    id: "section-resume",
    kind: "section",
    title: "December 2026 Resume",
    view: "resume",
    entityId: null,
    narration:
      "Here's my latest December 2026 resume. You can inspect it right here, open it in a new tab, or download the PDF.",
    summary: "One-page December 2026 resume PDF rendered in-browser.",
  });

  map.set("section-skills", {
    id: "section-skills",
    kind: "section",
    title: "Engineering Toolkit",
    view: "skills",
    entityId: null,
    narration:
      "Click any technology in this matrix and I'll tell you exactly where I've shipped it in production.",
    summary: "Skills across TypeScript, Python, Java, React, React Native, FastAPI, PyTorch, PostgreSQL, Kafka, and Docker.",
  });

  map.set("section-contact", {
    id: "section-contact",
    kind: "section",
    title: "Contact",
    view: "contact",
    entityId: null,
    narration:
      "If you're building in AI systems or full-stack infrastructure, feel free to copy my email or connect on LinkedIn.",
    summary: "Contact details: arahmanhs02@gmail.com, LinkedIn, GitHub.",
  });

  for (const role of experience) {
    const id = `exp-${role.id}`;
    map.set(id, {
      id,
      kind: "experience",
      title: role.company,
      view: "experience",
      entityId: role.id,
      narration: EXPERIENCE_NARRATIONS[id] || role.blurb,
      summary: `${role.company} (${role.stints[0]?.period || ""}) — ${role.role}. ${role.blurb}`,
    });
  }

  for (const proj of projects) {
    const id = projectCheckpointId(proj.title);
    map.set(id, {
      id,
      kind: "project",
      title: proj.title,
      view: "projects",
      entityId: proj.title,
      narration: CUSTOM_PROJECT_NARRATIONS[id] || proj.description,
      summary: `${proj.title} (${proj.year}, ${proj.status}) — ${proj.description}`,
    });
  }

  return map;
}

export const CHECKPOINTS = buildCheckpointsMap();

export function getCheckpointById(id) {
  return CHECKPOINTS.get(id) || null;
}

export function getCheckpointForProject(project) {
  if (!project?.title) return null;
  return CHECKPOINTS.get(projectCheckpointId(project.title)) || null;
}

export const GUIDED_TOUR_STOPS = [
  {
    checkpointId: "hero",
    view: "hero",
    spotlightCheckpointId: null,
  },
  {
    checkpointId: "exp-blovo",
    view: "experience",
    spotlightCheckpointId: "exp-blovo",
  },
  {
    checkpointId: "proj-dualwield",
    view: "spotlight",
    spotlightTitles: ["DualWield", "L-GRIP"],
    spotlightCheckpointId: "proj-dualwield",
  },
  {
    checkpointId: "proj-l-grip",
    view: "spotlight",
    spotlightTitles: ["DualWield", "L-GRIP"],
    spotlightCheckpointId: "proj-l-grip",
  },
  {
    checkpointId: "proj-immersestate",
    view: "spotlight",
    spotlightTitles: ["ImmersEstate", "Pantry"],
    spotlightCheckpointId: "proj-immersestate",
  },
  {
    checkpointId: "section-resume",
    view: "resume",
    spotlightCheckpointId: null,
  },
];
