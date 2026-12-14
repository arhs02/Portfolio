import {
  PROFILE,
  searchKnowledge,
  getAllProjects,
  getAllExperience,
} from "./knowledgeIndex.js";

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

function formatExperienceReply(role) {
  const period = role.stints[0]?.period || "";
  const metrics = role.headline
    .map((h) => `${h.value} ${h.label}`)
    .join(", ");
  return `At ${role.company} (${period}), I worked as ${role.role} in ${role.location}. ${role.blurb} Key outcomes: ${metrics}.`;
}

function formatProjectReply(proj) {
  const results = proj.caseStudy?.results?.slice(0, 2).join("; ");
  return `${proj.title} (${proj.year}, ${proj.status}): ${proj.description}${
    results ? ` Outcomes: ${results}.` : ""
  }`;
}

function detectIntentAndAction(rawQuery) {
  const q = String(rawQuery || "").toLowerCase().trim();
  const allProjects = getAllProjects();
  const allExp = getAllExperience();

  if (/\b(home|hero|center|reset|overview|back|main screen|full screen)\b/.test(q)) {
    return {
      intent: "home",
      toolCall: { name: "return_home", label: "Overview", args: {} },
      uiAction: { view: "hero" },
      reply:
        "Back on the overview. Ask about my current work at Blovo Animal Health, my ML research, or any project — I can pull up case studies or my resume right here.",
      suggestions: [
        "Blovo Animal Health",
        "Selected AI work",
        "DualWield",
        "Resume",
      ],
    };
  }

  // Direct project case study or specific project inquiry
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
          }
        : { view: "spotlight", spotlightType: "projects", titles: [matchedProject.title] },
      reply: formatProjectReply(matchedProject),
      suggestions: [
        `Open ${matchedProject.title.split(":")[0]} case study`,
        "Selected AI work",
        "Experience",
      ],
    };
  }

  // Specific company inquiry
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
      uiAction: { view: "spotlight", spotlightType: "experience", companyId: matchedExp.id },
      reply: formatExperienceReply(matchedExp),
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
      suggestions: ["Selected AI work", "All Experience", "Resume", "Get in touch"],
    };
  }

  // Fallback: Hybrid BM25 retrieval across the full portfolio corpus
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
        uiAction: { view: "spotlight", spotlightType: "projects", titles },
        reply: formatProjectReply(top.ref),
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
        uiAction: { view: "spotlight", spotlightType: "experience", companyId: top.ref.id },
        reply: formatExperienceReply(top.ref),
        suggestions: ["All Experience", "Selected AI work", "Resume"],
      };
    }
  }

  return {
    intent: "general",
    toolCall: null,
    uiAction: null,
    reply:
      "Ask about my role at Blovo Animal Health, my experience at Youro or SUNY, projects like DualWield and ImmersEstate, or ask to view my resume.",
    suggestions: ["Blovo Animal Health", "Selected AI work", "Resume", "Get in touch"],
  };
}

/**
 * Optional $0 BYOK Gemini Free Tier enhancement when the user supplies their own key.
 * Always falls back cleanly to the deterministic local Hybrid RAG reply.
 */
async function tryGeminiByok(message, localResult, geminiKey) {
  const cleanKey = String(geminiKey || "").trim();
  if (!cleanKey) return null;

  const hits = searchKnowledge(message, 4);
  const contextText = hits
    .map((h) => `[${h.doc.title}]: ${h.doc.text.slice(0, 600)}`)
    .join("\n");

  const systemPrompt =
    "You are Rahman Hussain speaking directly to a visitor on his personal portfolio. Answer strictly in first person ('I', 'my') in a calm, thoughtful, human editorial tone (2-3 sentences max, spoken-friendly), grounded ONLY in the retrieved facts below. Never invent links or private details about Blovo Animal Health.";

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
              text: `${systemPrompt}\n\nRetrieved portfolio context:\n${contextText}\n\nActive page context: ${localResult.toolCall ? localResult.toolCall.label : "Overview"}\n\nVisitor question: ${message}`,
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

export async function askAlterEgo(message, options = {}) {
  const local = detectIntentAndAction(message);
  let reply = local.reply;
  let engine = "Local";

  if (options.geminiKey) {
    try {
      const enhanced = await tryGeminiByok(message, local, options.geminiKey);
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
    toolCall: local.toolCall,
    uiAction: local.uiAction,
    suggestions: local.suggestions,
    engine,
  };
}
