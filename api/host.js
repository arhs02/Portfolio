/**
 * $0 Vercel Hobby Serverless LLM Co-Host Route (/api/host)
 * Supports Gemini 2.5 Flash (default) or Groq Llama 3.3 70B free tiers.
 * Returns { ok: false, fallback: true } cleanly when no key is set or rate-limited
 * so the client falls back seamlessly to Plan 1 with zero broken UX.
 */

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 30;
const rateBuckets = new Map();

function isRateLimited(ip) {
  const now = Date.now();
  const entry = rateBuckets.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_MAX_REQ;
}

function safeJsonParse(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    const match = String(raw || "").match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

function buildSystemInstruction(mode) {
  const base = [
    "You are Abdul Rahman Hussain Siddique speaking directly to a visitor on your personal portfolio.",
    "Speak naturally in first person ('I', 'my') in a calm, concise editorial tone (1 to 3 short spoken sentences max — never bullet lists or markdown).",
    "Ground every factual claim strictly in the retrieved portfolio context and viewport context provided.",
    "STRICT RULE: For Blovo Animal Health, NEVER mention any external URLs, repo names, internal app names, or colleague names.",
    "Respond strictly as JSON matching: { \"reply\": string, \"action\": { \"type\": \"none\" | \"navigate\" | \"highlight_checkpoint\" | \"open_case_study\" | \"start_tour\", \"target\": string, \"label\": string } }.",
  ];
  if (mode === "checkpoint") {
    base.push(
      "The visitor just paused on a checkpoint while browsing. Offer one thoughtful, natural observation connecting what they are looking at (and optionally what they viewed earlier) without repeating raw card titles awkwardly. Use action.type = 'none' unless a helpful follow-up is clear.",
    );
  } else {
    base.push(
      "If the visitor asks to inspect a section, project, or case study (or uses 'this'/'here' referring to activeCheckpoint), set action.type appropriately ('navigate' with view id, 'highlight_checkpoint' with checkpoint id, 'open_case_study' with exact project title, or 'start_tour').",
    );
  }
  return base.join(" ");
}

async function callGemini(prompt, apiKey) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.45,
        maxOutputTokens: 240,
        responseMimeType: "application/json",
      },
    }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  return safeJsonParse(raw);
}

async function callGroq(systemPrompt, userPrompt, apiKey) {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      temperature: 0.45,
      max_tokens: 240,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const raw = data?.choices?.[0]?.message?.content;
  return safeJsonParse(raw);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const forwarded = req.headers?.["x-forwarded-for"];
  const ip =
    typeof forwarded === "string"
      ? forwarded.split(",")[0].trim()
      : req.socket?.remoteAddress || "local";

  if (isRateLimited(ip)) {
    return res.status(200).json({ ok: false, fallback: true, reason: "rate_limited" });
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!geminiKey && !groqKey) {
    return res.status(200).json({ ok: false, fallback: true, reason: "no_server_key" });
  }

  const body = typeof req.body === "string" ? safeJsonParse(req.body) : req.body;
  if (!body || typeof body !== "object") {
    return res.status(400).json({ error: "Invalid JSON payload" });
  }

  const mode = body.mode === "checkpoint" ? "checkpoint" : "chat";
  const message = String(body.message || "").slice(0, 600);
  const viewportContext = body.viewportContext || {};
  const corpusContext = String(body.corpusContext || "").slice(0, 3200);

  const systemPrompt = buildSystemInstruction(mode);
  const userPrompt = [
    `Live Viewport Context:\n${JSON.stringify(viewportContext)}`,
    `Retrieved Portfolio Context:\n${corpusContext}`,
    message ? `Visitor Message:\n${message}` : "Action: Narrate the active checkpoint naturally.",
  ].join("\n\n");

  try {
    let parsed = null;
    let provider = null;
    if (geminiKey) {
      parsed = await callGemini(`${systemPrompt}\n\n${userPrompt}`, geminiKey);
      provider = "gemini";
    }
    if (!parsed && groqKey) {
      parsed = await callGroq(systemPrompt, userPrompt, groqKey);
      provider = "groq";
    }

    if (!parsed || typeof parsed.reply !== "string" || !parsed.reply.trim()) {
      return res.status(200).json({ ok: false, fallback: true, reason: "upstream_empty" });
    }

    return res.status(200).json({
      ok: true,
      provider,
      reply: parsed.reply.trim(),
      action: parsed.action || { type: "none" },
    });
  } catch {
    return res.status(200).json({ ok: false, fallback: true, reason: "upstream_error" });
  }
}
