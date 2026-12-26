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
    "Speak casually and naturally in first person ('I', 'my'), like a human introducing his own site in 1 to 2 short lines max (no bullet lists, no hyphens/em-dash padding, no sales fluff).",
    "Do not recite every metric or bullet already written on the card. Give the quick idea and point the visitor to the card or case study if they want details.",
    "Ground every factual claim strictly in the provided context.",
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

function chunkReplyWords(text, groupSize = 2) {
  const tokens = String(text || "").match(/\S+\s*/g);
  if (!tokens || tokens.length === 0) return [String(text || "")];
  const chunks = [];
  for (let i = 0; i < tokens.length; i += groupSize) {
    chunks.push(tokens.slice(i, i + groupSize).join(""));
  }
  return chunks;
}

function sendSseStream(res, { provider, reply, action }) {
  if (typeof res.status === "function") {
    res.status(200);
  } else {
    res.statusCode = 200;
  }
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }

  const writeEvent = (payload) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  for (const chunk of chunkReplyWords(reply)) {
    writeEvent({ token: chunk });
  }

  writeEvent({
    done: true,
    ok: true,
    provider,
    reply,
    action,
  });
  return res.end();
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
  const wantsStream =
    body.stream === true ||
    (body.stream !== false &&
      typeof req.headers?.accept === "string" &&
      req.headers.accept.includes("text/event-stream"));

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

    const reply = parsed.reply.trim();
    const action = parsed.action || { type: "none" };

    if (wantsStream) {
      return sendSseStream(res, { provider, reply, action });
    }

    return res.status(200).json({
      ok: true,
      provider,
      reply,
      action,
    });
  } catch {
    return res.status(200).json({ ok: false, fallback: true, reason: "upstream_error" });
  }
}
