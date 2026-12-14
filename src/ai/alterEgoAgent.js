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
    results ? ` Verified results: ${results}.` : ""
  }`;
}

function detectIntentAndAction(rawQuery) {
  const q = String(rawQuery || "").toLowerCase().trim();
  const allProjects = getAllProjects();
  const allExp = getAllExperience();

  if (/\b(home|hero|center|reset|back to face|main screen|full screen)\b/.test(q)) {
    return {
      intent: "home",
      toolCall: { name: "return_home", label: "return_home()", args: {} },
      uiAction: { view: "hero" },
      reply:
        "Returning to center stage. Ask me about my work at Blovo Animal Health, my AI research, or any of my 29 projects — I can pull up cards, case studies, or my resume on command.",
      suggestions: [
        "Current job at Blovo",
        "Show AI projects",
        "Open DualWield",
        "View Resume",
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
        label: wantsModal
          ? `open_case_study("${matchedProject.title}")`
          : `spawn_project_cards(["${matchedProject.title}"])`,
        args: { titles: [matchedProject.title] },
      },
      uiAction: wantsModal
        ? { view: "spotlight", spotlightType: "projects", titles: [matchedProject.title], openCaseStudyTitle: matchedProject.title }
        : { view: "spotlight", spotlightType: "projects", titles: [matchedProject.title] },
      reply: formatProjectReply(matchedProject),
      suggestions: [
        `Open ${matchedProject.title.split(":")[0]} case study`,
        "Show all AI projects",
        "Show experience",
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
        label: `show_experience("${matchedExp.id}")`,
        args: { companyId: matchedExp.id },
      },
      uiAction: { view: "spotlight", spotlightType: "experience", companyId: matchedExp.id },
      reply: formatExperienceReply(matchedExp),
      suggestions: ["Show all experience", "View Resume", "Show AI projects"],
    };
  }

  if (/\b(resume|cv|pdf|download)\b/.test(q)) {
    return {
      intent: "resume",
      toolCall: { name: "open_resume", label: "open_resume()", args: {} },
      uiAction: { view: "resume" },
      reply:
        "Pulling up my latest December 2026 resume now. It covers my current Full Stack Engineer role at Blovo Animal Health, SUNY Research Foundation, Youro, Goodz, DualWield, L-GRIP, and my MS in CSE from UB SUNY.",
      suggestions: ["Current job at Blovo", "Show AI projects", "Show skills"],
    };
  }

  if (/\b(contact|email|linkedin|github|hire|reach|connect|talk)\b/.test(q)) {
    return {
      intent: "contact",
      toolCall: { name: "show_contact", label: "show_contact()", args: {} },
      uiAction: { view: "contact" },
      reply: `You can reach me directly at ${PROFILE.email}, connect on LinkedIn (/in/rahman-hussain), or explore my code at github.com/arhs02. I'm based in ${PROFILE.location}.`,
      suggestions: ["View Resume", "Show experience", "Back to Hero"],
    };
  }

  if (/\b(skill|stack|tech|toolkit|languages|framework|frameworks)\b/.test(q)) {
    return {
      intent: "skills",
      toolCall: { name: "show_skills", label: "show_skills()", args: {} },
      uiAction: { view: "skills" },
      reply:
        "Here is my full engineering toolkit: TypeScript, Python, Java, and SQL across React, React Native, Expo, Three.js, Node.js, FastAPI, and Spring Boot — paired with PyTorch, LoRA, FAISS/RAG, PostgreSQL, Supabase, Redis, Kafka, Docker, AWS, and Sentry.",
      suggestions: ["Show AI projects", "Show experience", "View Resume"],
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
        label: `spawn_project_cards(filter="ai-ml")`,
        args: { filter: "ai-ml", titles: aiTitles },
      },
      uiAction: { view: "spotlight", spotlightType: "projects", titles: aiTitles },
      reply:
        "I've surfaced my top AI engineering builds: DualWield (blind Claude + Gemini cross-checking CLI with hostile-input sandboxing), L-GRIP (3 fused small models beating a fine-tuned 70B model on HDFS logs at ~4.5x speed), Image Indexing & Semantic Search (CLIP + FAISS), and Offline Trend Analyst (local LangGraph + Ollama).",
      suggestions: ["Open DualWield case study", "Tell me about L-GRIP", "Show all projects"],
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
        label: `spawn_project_cards(filter="mobile")`,
        args: { filter: "mobile", titles: mobileTitles },
      },
      uiAction: { view: "spotlight", spotlightType: "projects", titles: mobileTitles },
      reply:
        "Showing my mobile builds — including Pantry (Expo + Supabase RLS + Sentry), Pulse, Lock-IN, and SplitVoice — alongside my React Native production work at Blovo Animal Health, Youro, and Goodz.",
      suggestions: ["Current job at Blovo", "Show all projects", "View Resume"],
    };
  }

  if (/\b(experience|work|job|career|history|companies|internship)\b/.test(q)) {
    return {
      intent: "experience_all",
      toolCall: {
        name: "show_section",
        label: `show_section("experience")`,
        args: { section: "experience" },
      },
      uiAction: { view: "experience" },
      reply:
        "Pulling up my engineering timeline: currently Full Stack Engineer at Blovo Animal Health in San Francisco, previously Research Aide at SUNY Research Foundation, Software Engineer Intern at Youro, and Software Engineer at Goodz Pvt. Ltd.",
      suggestions: ["Current job at Blovo", "Show AI projects", "View Resume"],
    };
  }

  if (/\b(project|projects|portfolio|built|builds|work)\b/.test(q)) {
    return {
      intent: "projects_all",
      toolCall: {
        name: "show_section",
        label: `show_section("projects")`,
        args: { section: "projects" },
      },
      uiAction: { view: "projects" },
      reply:
        "Opening my 29 projects — highlighted by DualWield, L-GRIP, ImmersEstate (deployed live on Vercel with Three.js + PostgreSQL), Pantry, and Image Indexing & Semantic Search. Click any card for the full engineering case study.",
      suggestions: ["Show AI projects", "ImmersEstate demo", "View Resume"],
    };
  }

  if (/\b(who are you|about|intro|hello|hi|hey|yourself|education|degree|masters)\b/.test(q)) {
    return {
      intent: "about",
      toolCall: {
        name: "show_experience",
        label: `show_experience("blovo")`,
        args: { companyId: "blovo" },
      },
      uiAction: { view: "hero" },
      reply:
        "I'm Rahman Hussain — a Software & AI Engineer in San Francisco with an MS in Computer Science from UB SUNY. Right now I'm a Full Stack Engineer at Blovo Animal Health, and I love building multi-agent AI tools like DualWield, low-latency ML pipelines like L-GRIP, and interactive 3D apps like ImmersEstate.",
      suggestions: ["Show AI projects", "Show experience", "View Resume", "Contact"],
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
          label: `spawn_project_cards(${JSON.stringify(titles)})`,
          args: { titles },
        },
        uiAction: { view: "spotlight", spotlightType: "projects", titles },
        reply: formatProjectReply(top.ref),
        suggestions: ["Show all projects", "Show experience", "Back to Hero"],
      };
    }
    if (top.kind === "experience") {
      return {
        intent: "rag_experience",
        toolCall: {
          name: "show_experience",
          label: `show_experience("${top.ref.id}")`,
          args: { companyId: top.ref.id },
        },
        uiAction: { view: "spotlight", spotlightType: "experience", companyId: top.ref.id },
        reply: formatExperienceReply(top.ref),
        suggestions: ["Show all experience", "Show AI projects", "View Resume"],
      };
    }
  }

  return {
    intent: "general",
    toolCall: null,
    uiAction: null,
    reply:
      "I'm Rahman's 3D Alter Ego. Try asking me to show my AI projects, explain what I built at Blovo Animal Health or Youro, open ImmersEstate, or pull up my December 2026 resume.",
    suggestions: ["Current job at Blovo", "Show AI projects", "View Resume", "Contact"],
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
    "You are Rahman Hussain's Jarvis-style 3D portfolio alter ego. Answer strictly in first person ('I', 'my'), concisely (2-3 sentences max, spoken-friendly), grounded ONLY in the retrieved facts below. Never invent links or private details about Blovo Animal Health.";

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
              text: `${systemPrompt}\n\nRetrieved portfolio context:\n${contextText}\n\nUI Action already triggered: ${localResult.toolCall ? localResult.toolCall.label : "none"}\n\nVisitor question: ${message}`,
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
  let engine = "Local Hybrid RAG ($0)";

  if (options.geminiKey) {
    try {
      const enhanced = await tryGeminiByok(message, local, options.geminiKey);
      if (enhanced) {
        reply = enhanced;
        engine = "Gemini BYOK + Local RAG ($0)";
      }
    } catch {
      // Fallback cleanly to local Hybrid RAG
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
