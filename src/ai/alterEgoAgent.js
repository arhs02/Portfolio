import {
  PROFILE,
  searchKnowledge,
  getAllProjects,
  getAllExperience,
} from "./knowledgeIndex.js";
import { getCheckpointById, projectCheckpointId } from "./checkpoints.js";
import { callHostApi } from "./hostClient.js";

const AI_PROJECT_KEYWORDS = [
  "dualwield",
  "l-grip",
  "image indexing",
  "offline trend",
  "fire squad",
  "spectral",
  "cognito",
  "intellibot",
  "promptly",
  "healthai",
  "venyx",
];

const MOBILE_PROJECT_KEYWORDS = ["pantry", "pulse", "lock-in", "wallpaper", "splitvoice"];

const DEICTIC_PATTERN =
  /\b(this|here|it|that one|current|what am i looking at|explain this|tell me more|how did you build this|how did you test this|stack here|why did you build this)\b/i;

function formatExperienceReply(role, query = "") {
  const period = role.stints[0]?.period || "";
  const q = String(query || "").toLowerCase();

  if (/\b(test|testing|audit|bug|crash|security)\b/.test(q)) {
    const firstSec = role.stints[0]?.sections?.[1] || role.stints[0]?.sections?.[0];
    const detail = firstSec?.bullets?.[0]?.replace(/[*`]+/g, "") || role.blurb;
    return `At ${role.company} (${period}): ${detail}`;
  }

  if (/\b(stack|tech|built|build|architecture|tools)\b/.test(q)) {
    return `At ${role.company} (${period}), I built across ${role.stack.join(", ")}. ${role.blurb}`;
  }

  const metrics = role.headline
    .map((h) => `${h.value} ${h.label}`)
    .join(", ");
  return `At ${role.company} (${period}), I worked as ${role.role} in ${role.location}. ${role.blurb} Key outcomes: ${metrics}.`;
}

function formatProjectReply(proj, query = "") {
  const q = String(query || "").toLowerCase();
  const cs = proj.caseStudy || {};

  if (/\b(test|testing|eval|result|outcome|benchmark|metric)\b/.test(q) && cs.results?.length) {
    return `For ${proj.title}, key verified results: ${cs.results.slice(0, 2).join("; ")}.`;
  }
  if (/\b(why|problem|challenge|constraint)\b/.test(q) && cs.problem) {
    return `${proj.title} tackles this problem: ${cs.problem}`;
  }
  if (/\b(how|build|built|approach|stack|architecture)\b/.test(q) && cs.approach) {
    const firstPara = cs.approach.split("\n\n")[0];
    return `How I built ${proj.title} (${(proj.tech || []).slice(0, 5).join(", ")}): ${firstPara}`;
  }

  const results = cs.results?.slice(0, 2).join("; ");
  return `${proj.title} (${proj.year}, ${proj.status}): ${proj.description}${
    results ? ` Outcomes: ${results}.` : ""
  }`;
}

function resolveDeicticContext(rawQuery, viewportContext) {
  const active = viewportContext?.activeCheckpoint;
  if (!active || !DEICTIC_PATTERN.test(String(rawQuery || ""))) return null;

  const allProjects = getAllProjects();
  const allExp = getAllExperience();

  if (active.kind === "project") {
    const proj = allProjects.find((p) => p.title === active.entityId);
    if (proj) {
      const wantsModal = /\b(open|case study|details|deep dive)\b/i.test(rawQuery);
      return {
        intent: "deictic_project",
        toolCall: {
          name: wantsModal ? "open_case_study" : "highlight_checkpoint",
          label: proj.title.split(":")[0].trim(),
          args: { titles: [proj.title] },
        },
        uiAction: wantsModal
          ? {
              view: "spotlight",
              spotlightType: "projects",
              titles: [proj.title],
              openCaseStudyTitle: proj.title,
            }
          : {
              highlightCheckpointId: active.id,
            },
        reply: formatProjectReply(proj, rawQuery),
        suggestions: [
          `Open ${proj.title.split(":")[0]} case study`,
          "Selected AI work",
          "All Projects",
        ],
      };
    }
  }

  if (active.kind === "experience") {
    const role = allExp.find((r) => r.id === active.entityId);
    if (role) {
      return {
        intent: "deictic_experience",
        toolCall: {
          name: "highlight_checkpoint",
          label: role.company,
          args: { companyId: role.id },
        },
        uiAction: {
          highlightCheckpointId: active.id,
        },
        reply: formatExperienceReply(role, rawQuery),
        suggestions: ["All Experience", "Selected AI work", "Resume"],
      };
    }
  }

  const cp = getCheckpointById(active.id);
  if (cp) {
    return {
      intent: "deictic_section",
      toolCall: { name: "highlight_checkpoint", label: cp.title, args: { id: cp.id } },
      uiAction: null,
      reply: cp.narration,
      suggestions: ["Blovo Animal Health", "Selected AI work", "Resume"],
    };
  }

  return null;
}

function detectIntentAndAction(rawQuery, viewportContext) {
  const q = String(rawQuery || "").toLowerCase().trim();
  const allProjects = getAllProjects();
  const allExp = getAllExperience();

  // First check contextual "this / here / explain this" references against the live viewport
  const deictic = resolveDeicticContext(rawQuery, viewportContext);
  if (deictic) return deictic;

  if (/\b(tour|walkthrough|guide me|show me around|walk me through)\b/.test(q)) {
    return {
      intent: "start_tour",
      toolCall: { name: "start_tour", label: "60s Guided Tour", args: {} },
      uiAction: { startTour: true },
      reply:
        "Starting a quick guided tour of my portfolio — beginning with my current work at Blovo Animal Health, then DualWield, L-GRIP, ImmersEstate, and my resume.",
      suggestions: ["Stop tour", "Blovo Animal Health", "Selected AI work"],
    };
  }

  if (/\b(home|hero|center|reset|overview|back|main screen|full screen)\b/.test(q)) {
    return {
      intent: "home",
      toolCall: { name: "return_home", label: "Overview", args: {} },
      uiAction: { view: "hero" },
      reply:
        "Back on the overview. Ask about my current work at Blovo Animal Health, my ML research, or any project — or start a 60-second guided tour.",
      suggestions: [
        "Blovo Animal Health",
        "Selected AI work",
        "DualWield",
        "Resume",
      ],
    };
  }

  const matchedProject = allProjects.find((p) => {
    const t = p.title.toLowerCase();
    const shortName = t.split(":")[0].trim();
    return q.includes(t) || (shortName.length >= 4 && q.includes(shortName));
  });

  if (matchedProject) {
    const wantsModal = /\b(open|case study|details|deep dive|modal|read)\b/.test(q);
    return {
      intent: "project_detail",
      toolCall: {
        name: wantsModal ? "open_case_study" : "spawn_project_cards",
        label: matchedProject.title.split(":")[0].trim(),
        args: { titles: [matchedProject.title] },
      },
      uiAction: wantsModal
        ? {
            view: "spotlight",
            spotlightType: "projects",
            titles: [matchedProject.title],
            openCaseStudyTitle: matchedProject.title,
            highlightCheckpointId: projectCheckpointId(matchedProject.title),
          }
        : {
            view: "spotlight",
            spotlightType: "projects",
            titles: [matchedProject.title],
            highlightCheckpointId: projectCheckpointId(matchedProject.title),
          },
      reply: formatProjectReply(matchedProject, rawQuery),
      suggestions: [
        `Open ${matchedProject.title.split(":")[0]} case study`,
        "Selected AI work",
        "Experience",
      ],
    };
  }

  const matchedExp = allExp.find(
    (e) =>
      q.includes(e.id) ||
      q.includes(e.company.toLowerCase()) ||
      (e.id === "blovo" && /\b(current job|current role|blovo|pet health|now)\b/.test(q)) ||
      (e.id === "suny" && /\b(suny|research aide|anomaly|supercomputer)\b/.test(q)) ||
      (e.id === "youro" && /\b(youro|urology|telehealth|intern)\b/.test(q)) ||
      (e.id === "goodz" && /\b(goodz|hyderabad|paytm|vendor|marketplace)\b/.test(q)),
  );

  if (matchedExp) {
    return {
      intent: "experience_detail",
      toolCall: {
        name: "show_experience",
        label: matchedExp.company,
        args: { companyId: matchedExp.id },
      },
      uiAction: {
        view: "spotlight",
        spotlightType: "experience",
        companyId: matchedExp.id,
        highlightCheckpointId: `exp-${matchedExp.id}`,
      },
      reply: formatExperienceReply(matchedExp, rawQuery),
      suggestions: ["All Experience", "Resume", "Selected AI work"],
    };
  }

  if (/\b(resume|cv|pdf|download)\b/.test(q)) {
    return {
      intent: "resume",
      toolCall: { name: "open_resume", label: "December 2026 Resume", args: {} },
      uiAction: { view: "resume" },
      reply:
        "Here is my December 2026 resume. It covers my current role at Blovo Animal Health alongside SUNY Research Foundation, Youro, Goodz, DualWield, L-GRIP, and my MS in Computer Science from UB SUNY.",
      suggestions: ["Blovo Animal Health", "Selected AI work", "Toolkit"],
    };
  }

  if (/\b(contact|email|linkedin|github|hire|reach|connect|talk|touch)\b/.test(q)) {
    return {
      intent: "contact",
      toolCall: { name: "show_contact", label: "Contact", args: {} },
      uiAction: { view: "contact" },
      reply: `You can write to me at ${PROFILE.email}, connect on LinkedIn (/in/rahman-hussain), or browse my public work on GitHub (/arhs02). I'm based in ${PROFILE.location}.`,
      suggestions: ["Resume", "All Experience", "Overview"],
    };
  }

  if (/\b(skill|stack|tech|toolkit|languages|framework|frameworks)\b/.test(q)) {
    return {
      intent: "skills",
      toolCall: { name: "show_skills", label: "Engineering Toolkit", args: {} },
      uiAction: { view: "skills" },
      reply:
        "I work across TypeScript, Python, Java, and SQL with React, React Native, Expo, Three.js, Node.js, FastAPI, and Spring Boot — paired with PyTorch, LoRA, FAISS/RAG, PostgreSQL, Supabase, Redis, Kafka, Docker, AWS, and Sentry.",
      suggestions: ["Selected AI work", "All Experience", "Resume"],
    };
  }

  if (/\b(ai|ml|rag|llm|agent|model|machine learning|pytorch|lora)\b/.test(q)) {
    const aiTitles = allProjects
      .filter((p) =>
        AI_PROJECT_KEYWORDS.some((kw) => p.title.toLowerCase().includes(kw)),
      )
      .slice(0, 6)
      .map((p) => p.title);
    return {
      intent: "ai_projects",
      toolCall: {
        name: "spawn_project_cards",
        label: "Selected AI & ML work",
        args: { filter: "ai-ml", titles: aiTitles },
      },
      uiAction: { view: "spotlight", spotlightType: "projects", titles: aiTitles },
      reply:
        "Here are my recent AI engineering builds: DualWield (a blind Claude and Gemini review CLI with hostile-input isolation), L-GRIP (three fused small models beating a fine-tuned 70B model on HDFS logs at ~4.5x speed), Image Indexing & Semantic Search, and Offline Trend Analyst.",
      suggestions: ["Open DualWield case study", "L-GRIP", "All Projects"],
    };
  }

  if (/\b(mobile|expo|react native|ios|android|app)\b/.test(q)) {
    const mobileTitles = allProjects
      .filter((p) =>
        MOBILE_PROJECT_KEYWORDS.some((kw) => p.title.toLowerCase().includes(kw)),
      )
      .slice(0, 6)
      .map((p) => p.title);
    return {
      intent: "mobile_projects",
      toolCall: {
        name: "spawn_project_cards",
        label: "Mobile & cross-platform work",
        args: { filter: "mobile", titles: mobileTitles },
      },
      uiAction: { view: "spotlight", spotlightType: "projects", titles: mobileTitles },
      reply:
        "Pulling up my mobile work — including Pantry (Expo, Supabase Row Level Security, and Sentry), Pulse, Lock-IN, and SplitVoice — alongside my React Native engineering at Blovo Animal Health, Youro, and Goodz.",
      suggestions: ["Blovo Animal Health", "All Projects", "Resume"],
    };
  }

  if (/\b(experience|work|job|career|history|companies|internship)\b/.test(q)) {
    return {
      intent: "experience_all",
      toolCall: {
        name: "show_section",
        label: "All Experience",
        args: { section: "experience" },
      },
      uiAction: { view: "experience" },
      reply:
        "Here is my engineering timeline: currently Full Stack Engineer at Blovo Animal Health in San Francisco, previously Research Aide at SUNY Research Foundation, Software Engineer Intern at Youro, and Software Engineer at Goodz Pvt. Ltd.",
      suggestions: ["Blovo Animal Health", "Selected AI work", "Resume"],
    };
  }

  if (/\b(project|projects|portfolio|built|builds|work)\b/.test(q)) {
    return {
      intent: "projects_all",
      toolCall: {
        name: "show_section",
        label: "All Projects",
        args: { section: "projects" },
      },
      uiAction: { view: "projects" },
      reply:
        "Opening the full archive of 29 projects — including DualWield, L-GRIP, ImmersEstate (live on Vercel with Three.js and PostgreSQL), Pantry, and Image Indexing & Semantic Search. Select any project to read its case study.",
      suggestions: ["Selected AI work", "ImmersEstate", "Resume"],
    };
  }

  if (/\b(who are you|about|intro|hello|hi|hey|yourself|education|degree|masters)\b/.test(q)) {
    return {
      intent: "about",
      toolCall: {
        name: "show_experience",
        label: "Blovo Animal Health",
        args: { companyId: "blovo" },
      },
      uiAction: { view: "hero" },
      reply:
        "I'm Rahman Hussain — a software and AI engineer in San Francisco with an MS in Computer Science from UB SUNY. I'm currently at Blovo Animal Health, and outside of work I build systems like DualWield, L-GRIP, and ImmersEstate.",
      suggestions: ["Take a 60s tour", "Selected AI work", "All Experience", "Resume"],
    };
  }

  const hits = searchKnowledge(q, 3).filter((h) => h.score > 0.25);
  if (hits.length > 0) {
    const top = hits[0].doc;
    if (top.kind === "project") {
      const titles = hits.filter((h) => h.doc.kind === "project").map((h) => h.doc.ref.title);
      return {
        intent: "rag_project",
        toolCall: {
          name: "spawn_project_cards",
          label: top.ref.title.split(":")[0].trim(),
          args: { titles },
        },
        uiAction: {
          view: "spotlight",
          spotlightType: "projects",
          titles,
          highlightCheckpointId: projectCheckpointId(top.ref.title),
        },
        reply: formatProjectReply(top.ref, rawQuery),
        suggestions: ["All Projects", "All Experience", "Overview"],
      };
    }
    if (top.kind === "experience") {
      return {
        intent: "rag_experience",
        toolCall: {
          name: "show_experience",
          label: top.ref.company,
          args: { companyId: top.ref.id },
        },
        uiAction: {
          view: "spotlight",
          spotlightType: "experience",
          companyId: top.ref.id,
          highlightCheckpointId: `exp-${top.ref.id}`,
        },
        reply: formatExperienceReply(top.ref, rawQuery),
        suggestions: ["All Experience", "Selected AI work", "Resume"],
      };
    }
  }

  return {
    intent: "general",
    toolCall: null,
    uiAction: null,
    reply:
      "Ask about my role at Blovo Animal Health, my experience at Youro or SUNY, projects like DualWield and ImmersEstate, or ask for a quick guided tour.",
    suggestions: ["Take a 60s tour", "Blovo Animal Health", "Selected AI work", "Resume"],
  };
}

function mapHostActionToUi(hostAction, fallbackUiAction) {
  if (!hostAction || hostAction.type === "none") return fallbackUiAction;
  if (hostAction.type === "start_tour") return { startTour: true };
  if (hostAction.type === "navigate" && hostAction.target) {
    return { view: hostAction.target };
  }
  if (hostAction.type === "highlight_checkpoint" && hostAction.target) {
    return { highlightCheckpointId: hostAction.target };
  }
  if (hostAction.type === "open_case_study" && hostAction.target) {
    return {
      view: "spotlight",
      spotlightType: "projects",
      titles: [hostAction.target],
      openCaseStudyTitle: hostAction.target,
    };
  }
  return fallbackUiAction;
}

async function tryGeminiByok(message, localResult, viewportContext, geminiKey) {
  const cleanKey = String(geminiKey || "").trim();
  if (!cleanKey) return null;

  const hits = searchKnowledge(message, 4);
  const contextText = hits
    .map((h) => `[${h.doc.title}]: ${h.doc.text.slice(0, 600)}`)
    .join("\n");

  const systemPrompt =
    "You are Rahman Hussain speaking directly to a visitor on his personal portfolio. Answer strictly in first person ('I', 'my') in a calm, thoughtful, human editorial tone (1-3 sentences max, spoken-friendly), grounded ONLY in the retrieved facts and live viewport context below. Never invent links or private details about Blovo Animal Health.";

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(cleanKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `${systemPrompt}\n\nLive Viewport Context:\n${JSON.stringify(viewportContext || {})}\n\nRetrieved portfolio context:\n${contextText}\n\nActive page context: ${localResult.toolCall ? localResult.toolCall.label : "Overview"}\n\nVisitor question: ${message}`,
            },
          ],
        },
      ],
      generationConfig: { temperature: 0.4, maxOutputTokens: 180 },
    }),
  });

  if (!res.ok) return null;
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  return text || null;
}

function buildRetrievedDocs(query, topK = 4) {
  const hits = searchKnowledge(query, topK);
  const retrievedDocs = hits.map((h) => ({
    id: h.doc.id,
    kind: h.doc.kind,
    title: h.doc.title,
    score: Number(h.score.toFixed(2)),
    preview: h.doc.text.slice(0, 140),
  }));
  return { hits, retrievedDocs };
}

function buildTrace({
  engine,
  startedAt,
  activeCheckpoint,
  retrievedDocs,
  toolCall,
}) {
  return {
    route: engine === "Local" ? "Local BM25" : engine,
    latencyMs: Math.round(performance.now() - startedAt),
    activeCheckpoint: activeCheckpoint || null,
    retrievedDocs,
    toolCall: toolCall || null,
  };
}

export async function askAlterEgo(message, options = {}) {
  const startedAt = performance.now();
  const { geminiKey, viewportContext, onToken } = options;
  const local = detectIntentAndAction(message, viewportContext);
  let reply = local.reply;
  let uiAction = local.uiAction;
  let toolCall = local.toolCall;
  let engine = "Local";

  const { hits, retrievedDocs } = buildRetrievedDocs(message, 4);
  const corpusContext = hits
    .map((h) => `[${h.doc.title}]: ${h.doc.text.slice(0, 550)}`)
    .join("\n");

  // 1. Try $0 Vercel serverless route (/api/host) when running on Vercel
  const serverRes = await callHostApi({
    mode: "chat",
    message,
    viewportContext,
    corpusContext,
    stream: Boolean(onToken),
    onToken,
  });

  if (serverRes?.reply) {
    reply = serverRes.reply;
    uiAction = mapHostActionToUi(serverRes.action, local.uiAction);
    if (serverRes.action?.label) {
      toolCall = {
        name: serverRes.action.type,
        label: serverRes.action.label,
        args: { target: serverRes.action.target },
      };
    }
    engine = serverRes.provider === "groq" ? "Groq Live" : "Gemini Live";
  } else if (geminiKey) {
    // 2. Fallback to optional session BYOK Gemini key
    try {
      const enhanced = await tryGeminiByok(message, local, viewportContext, geminiKey);
      if (enhanced) {
        reply = enhanced;
        engine = "Gemini BYOK";
      }
    } catch {
      // Fallback cleanly to local reply
    }
  }

  return {
    reply,
    toolCall,
    uiAction,
    suggestions: local.suggestions,
    engine,
    trace: buildTrace({
      engine,
      startedAt,
      activeCheckpoint: viewportContext?.activeCheckpoint || null,
      retrievedDocs,
      toolCall,
    }),
  };
}

export async function narrateCheckpoint(checkpoint, options = {}) {
  if (!checkpoint) return null;
  const startedAt = performance.now();
  const { geminiKey, viewportContext, onToken } = options;
  let reply = checkpoint.narration;
  let engine = "Local";

  const corpusContext = checkpoint.summary || checkpoint.narration;
  const { retrievedDocs } = buildRetrievedDocs(
    checkpoint.title || corpusContext || "",
    4,
  );
  const serverRes = await callHostApi({
    mode: "checkpoint",
    message: `The visitor just paused on ${checkpoint.title}. Give a brief, natural 1-2 sentence aside as Rahman.`,
    viewportContext,
    corpusContext,
    stream: Boolean(onToken),
    onToken,
  });

  if (serverRes?.reply) {
    reply = serverRes.reply;
    engine = serverRes.provider === "groq" ? "Groq Live" : "Gemini Live";
  } else if (geminiKey) {
    try {
      const enhanced = await tryGeminiByok(
        `I just scrolled to ${checkpoint.title}. Briefly tell me what matters most here in 1-2 short sentences.`,
        { toolCall: { label: checkpoint.title } },
        viewportContext,
        geminiKey,
      );
      if (enhanced) {
        reply = enhanced;
        engine = "Gemini BYOK";
      }
    } catch {
      // Keep local checkpoint narration
    }
  }

  const toolCall = { name: "checkpoint", label: checkpoint.title };

  return {
    checkpoint,
    reply,
    engine,
    trace: buildTrace({
      engine,
      startedAt,
      activeCheckpoint: viewportContext?.activeCheckpoint || {
        id: checkpoint.id,
        kind: checkpoint.kind || "section",
        entityId: checkpoint.entityId ?? null,
        title: checkpoint.title,
      },
      retrievedDocs,
      toolCall,
    }),
  };
}
