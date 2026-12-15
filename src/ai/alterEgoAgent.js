import {
  PROFILE,
  searchKnowledge,
  getAllProjects,
  getAllExperience,
  getLastSearchTelemetry,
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
    return `At ${role.company} (${period}), I focused on reliability and stability across the stack. Full breakdown is on the card.`;
  }

  if (/\b(stack|tech|built|build|architecture|tools)\b/.test(q)) {
    return `At ${role.company} (${period}), I worked mostly with ${role.stack.slice(0, 5).join(", ")}. The card has the rest.`;
  }

  return `At ${role.company} (${period}), I worked as ${role.role} in ${role.location}. I'll let the card do the talking for the details.`;
}

function formatProjectReply(proj, query = "") {
  const q = String(query || "").toLowerCase();
  const cs = proj.caseStudy || {};

  if (/\b(test|testing|eval|result|outcome|benchmark|metric)\b/.test(q) && cs.results?.length) {
    return `Quick snapshot for ${proj.title}: ${cs.results[0]}. Open the case study if you want the full numbers.`;
  }
  if (/\b(why|problem|challenge|constraint)\b/.test(q) && cs.problem) {
    return `I built ${proj.title} to solve a pretty specific bottleneck. Check the problem section in the card.`;
  }
  if (/\b(how|build|built|approach|stack|architecture)\b/.test(q) && cs.approach) {
    return `I built ${proj.title} using ${(proj.tech || []).slice(0, 4).join(", ")}. You can read the architecture inside the card.`;
  }

  return `This is ${proj.title} (${proj.year}). Open the card for the full story and stack.`;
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
        "Sure — let's take a quick walk through my work, starting with Blovo Animal Health.",
      suggestions: ["Stop tour", "Blovo Animal Health", "Selected AI work"],
    };
  }

  if (/\b(home|hero|center|reset|overview|back|main screen|full screen)\b/.test(q)) {
    return {
      intent: "home",
      toolCall: { name: "return_home", label: "Overview", args: {} },
      uiAction: { view: "hero" },
      reply:
        "Back on the overview. Scroll around or jump into any project, experience, or the tour.",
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
      toolCall: { name: "open_resume", label: "Resume", args: {} },
      uiAction: { view: "resume" },
      reply:
        "Here's my one-page resume. You can view it inline or grab the PDF.",
      suggestions: ["Blovo Animal Health", "Selected AI work", "Toolkit"],
    };
  }

  if (/\b(contact|email|linkedin|github|hire|reach|connect|talk|touch)\b/.test(q)) {
    return {
      intent: "contact",
      toolCall: { name: "show_contact", label: "Contact", args: {} },
      uiAction: { view: "contact" },
      reply: `You can email me at ${PROFILE.email}, or catch me on GitHub and LinkedIn.`,
      suggestions: ["Resume", "All Experience", "Overview"],
    };
  }

  if (/\b(skill|stack|tech|toolkit|languages|framework|frameworks)\b/.test(q)) {
    return {
      intent: "skills",
      toolCall: { name: "show_skills", label: "Engineering Toolkit", args: {} },
      uiAction: { view: "skills" },
      reply:
        "That's my core toolkit — TypeScript, Python, Java, React, PyTorch, and cloud infra. Check the groups below.",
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
        "Here are a few of my AI builds like DualWield and L-GRIP. Click any card for the story and benchmarks.",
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
        "These are my mobile builds, including Pantry, plus my React Native work at Blovo Animal Health, Youro, and Goodz.",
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
        "Here's where I've worked — Blovo Animal Health, SUNY Research Foundation, Youro, and Goodz. Expand any role to read more.",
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
        "Here's the full archive — things like DualWield, L-GRIP, ImmersEstate, and Pantry. Pick any card to read more.",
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
        "I'm Rahman Hussain, a software and AI engineer in San Francisco with an MS in CS from UB SUNY, currently at Blovo Animal Health.",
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
      "Ask me about Blovo Animal Health, SUNY, Youro, DualWield, or ImmersEstate — or start the quick tour.",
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
  const searchMeta = getLastSearchTelemetry();
  const retrievedDocs = hits.map((h) => ({
    id: h.doc.id,
    kind: h.doc.kind,
    title: h.doc.title,
    score: Number(h.score.toFixed(2)),
    preview: h.doc.text.slice(0, 140),
  }));
  return { hits, retrievedDocs, searchMeta };
}

function buildTrace({
  engine,
  startedAt,
  activeCheckpoint,
  retrievedDocs,
  searchMeta,
  toolCall,
}) {
  const backend = searchMeta?.backend || "js-fallback";
  return {
    route:
      engine === "Local"
        ? backend === "rust-wasm"
          ? "Rust/WASM BM25"
          : "Local BM25"
        : engine,
    searchBackend: backend,
    retrievalUs: searchMeta?.retrievalUs ?? null,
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

  const { hits, retrievedDocs, searchMeta } = buildRetrievedDocs(message, 4);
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
      searchMeta,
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
  const { retrievedDocs, searchMeta } = buildRetrievedDocs(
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
      searchMeta,
      toolCall,
    }),
  };
}
