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
    "DualWield makes Claude and Gemini review each other blind so neither favors its own answer. Open the case study for how it works.",
  "proj-l-grip":
    "L-GRIP uses three small LoRA models for log anomaly detection instead of one huge 70B model. Check the case study for the benchmarks.",
  "proj-immersestate":
    "ImmersEstate turns room photos into interactive 3D walkthroughs on the web. You can try the live demo right from the card.",
  "proj-pantry":
    "Pantry is an Expo mobile app backed by Supabase and Sentry. Open the case study to see how the auth and data layer work.",
  "proj-image-indexing-semantic-search":
    "A CPU-only photo search tool using face and object tags before vector search. The full pipeline is in the case study.",
  "proj-offline-trend-analyst":
    "Offline Trend Analyst runs research locally with Ollama so nothing leaves the machine. Open the card for the setup.",
};

const EXPERIENCE_NARRATIONS = {
  "exp-blovo":
    "I'm currently a full stack engineer at Blovo Animal Health. Hit Read more if you want the details.",
  "exp-suny":
    "At SUNY Research Foundation, I worked on ML log anomaly detection. Open the card for the setup.",
  "exp-youro":
    "At Youro, I built the patient apps and a RAG assist tool. Click in to see what we shipped.",
  "exp-goodz":
    "At Goodz, I worked on the marketplace backend, payments, and catalog. Hit Read more for the full story.",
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
      "Hey, I'm Rahman. Click around the tabs or ask me anything in the chat.",
    summary: "Abdul Rahman Hussain Siddique — Software & AI Engineer in San Francisco.",
  });

  map.set("section-experience", {
    id: "section-experience",
    kind: "section",
    title: "Experience",
    view: "experience",
    entityId: null,
    narration:
      "Here's where I've worked so far. Open any role if you want the full breakdown.",
    summary: "Four roles across Blovo Animal Health, SUNY Research Foundation, Youro, and Goodz.",
  });

  map.set("section-projects", {
    id: "section-projects",
    kind: "section",
    title: "Projects",
    view: "projects",
    entityId: null,
    narration:
      "Here's what I've built on my own and in school. Filter by stack or click into any case study.",
    summary: "29 projects including DualWield, L-GRIP, ImmersEstate, and Pantry.",
  });

  map.set("section-resume", {
    id: "section-resume",
    kind: "section",
    title: "Resume",
    view: "resume",
    entityId: null,
    narration:
      "Here's my resume if you want the one-page version. Grab the PDF or ask if anything stands out.",
    summary: "One-page resume PDF rendered in-browser.",
  });

  map.set("section-skills", {
    id: "section-skills",
    kind: "section",
    title: "Skills",
    view: "skills",
    entityId: null,
    narration:
      "This is the stack I use most. Tap any tool and I'll show you where I shipped it.",
    summary: "TypeScript, Python, Java, React, React Native, FastAPI, PyTorch, PostgreSQL, Kafka, Docker.",
  });

  map.set("section-contact", {
    id: "section-contact",
    kind: "section",
    title: "Contact",
    view: "contact",
    entityId: null,
    narration:
      "Best way to reach me is email or LinkedIn. Always happy to talk engineering.",
    summary: "Email arahmanhs02@gmail.com, LinkedIn /in/rahman-hussain, GitHub /arhs02.",
  });

  for (const role of experience) {
    const id = `exp-${role.id}`;
    map.set(id, {
      id,
      kind: "experience",
      title: role.company,
      view: "experience",
      entityId: role.id,
      narration:
        EXPERIENCE_NARRATIONS[id] ||
        `Here's my time at ${role.company}. Hit Read more if you want the details.`,
      summary: `${role.company} (${role.stints[0]?.period || ""}) — ${role.role}.`,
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
      narration:
        CUSTOM_PROJECT_NARRATIONS[id] ||
        `${proj.title} (${proj.year}). Open the case study if you want the full story.`,
      summary: `${proj.title} (${proj.year}) — ${proj.description}`,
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
