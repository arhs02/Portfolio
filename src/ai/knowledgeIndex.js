import experience from "../data/experience.js";
import projects from "../data/projects.js";
import { getWasmEngineExports, isWasmEngineReady } from "../wasm/engineBridge.js";

export const PROFILE = {
  name: "Rahman Hussain",
  fullName: "Abdul Rahman Hussain Siddique",
  role: "Software & AI Engineer",
  location: "San Francisco, CA",
  email: "arahmanhs02@gmail.com",
  linkedin: "https://linkedin.com/in/rahman-hussain",
  github: "https://github.com/arhs02",
  portfolio: "https://arhs02.github.io/Portfolio/",
  education: [
    {
      school: "University at Buffalo, SUNY",
      degree: "Master of Science in Computer Science and Engineering",
      date: "May 2026",
    },
    {
      school: "Osmania University",
      degree: "Bachelor of Engineering in Information Technology",
      date: "Jun 2024",
    },
  ],
  skillGroups: [
    {
      group: "Languages",
      items: ["TypeScript", "JavaScript", "Python", "Rust", "WebAssembly", "Java", "SQL"],
    },
    {
      group: "Frontend & Mobile",
      items: ["React", "React Native", "Expo", "Angular", "Three.js", "Tailwind CSS"],
    },
    {
      group: "Backend & AI",
      items: ["Node.js", "Spring Boot", "FastAPI", "REST APIs", "WebSockets", "PyTorch", "LoRA", "RAG / FAISS"],
    },
    {
      group: "Data & Infra",
      items: ["PostgreSQL", "Supabase", "MySQL", "Redis", "Kafka", "Neo4j", "Docker", "AWS (EC2, S3, CloudFront, SQS)", "GitHub Actions", "Sentry"],
    },
    {
      group: "Testing",
      items: ["Jest", "React Testing Library", "pytest", "JUnit"],
    },
  ],
};

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "to", "of",
  "and", "or", "in", "on", "at", "for", "with", "about", "me", "my", "you",
  "your", "i", "we", "they", "it", "this", "that", "what", "which", "who",
  "how", "why", "can", "could", "tell", "show", "have", "has", "do", "does",
  "did", "from", "by", "as", "into", "up", "more", "some", "any", "all",
]);

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9+.#-]+/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

function buildDocuments() {
  const docs = [];

  docs.push({
    id: "profile-bio",
    kind: "profile",
    title: `${PROFILE.fullName} — Overview`,
    ref: PROFILE,
    text: [
      PROFILE.fullName,
      PROFILE.name,
      PROFILE.role,
      PROFILE.location,
      "MS Computer Science and Engineering University at Buffalo SUNY May 2026",
      "BE Information Technology Osmania University Jun 2024",
      "Full Stack Engineer Blovo Animal Health SUNY Research Foundation Youro Goodz DualWield L-GRIP ImmersEstate Pantry",
    ].join(" "),
  });

  for (const role of experience) {
    const bulletText = role.stints
      .flatMap((st) =>
        st.sections.flatMap((sec) => [sec.title, ...sec.bullets]),
      )
      .join(" ");

    docs.push({
      id: `exp-${role.id}`,
      kind: "experience",
      title: `${role.company} — ${role.role}`,
      ref: role,
      text: [
        role.company,
        role.role,
        role.project || "",
        role.location,
        role.stack.join(" "),
        role.blurb,
        role.headline.map((h) => `${h.value} ${h.label}`).join(" "),
        bulletText,
      ].join(" "),
    });
  }

  for (const proj of projects) {
    const cs = proj.caseStudy || {};
    docs.push({
      id: `proj-${proj.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      kind: "project",
      title: proj.title,
      ref: proj,
      text: [
        proj.title,
        String(proj.year || ""),
        proj.status || "",
        proj.description || "",
        (proj.tech || []).join(" "),
        cs.problem || "",
        (cs.constraints || []).join(" "),
        cs.approach || "",
        (cs.results || []).join(" "),
        (cs.highlights || []).join(" "),
      ].join(" "),
    });
  }

  return docs.map((d) => {
    const tokens = tokenize(`${d.title} ${d.title} ${d.text}`);
    const tf = new Map();
    for (const tok of tokens) {
      tf.set(tok, (tf.get(tok) || 0) + 1);
    }
    return { ...d, tokens, len: tokens.length, tf };
  });
}

const CORPUS = buildDocuments();
const AVG_LEN =
  CORPUS.reduce((acc, d) => acc + d.len, 0) / Math.max(CORPUS.length, 1);

const DF = new Map();
for (const doc of CORPUS) {
  for (const term of doc.tf.keys()) {
    DF.set(term, (DF.get(term) || 0) + 1);
  }
}

let wasmSearchIndex = null;
let lastSearchTelemetry = { backend: "js-fallback", retrievalUs: 0 };

function ensureWasmSearchIndex() {
  const exports = getWasmEngineExports();
  if (!exports) return null;
  if (wasmSearchIndex && wasmSearchIndex.doc_count() === CORPUS.length) {
    return wasmSearchIndex;
  }

  const engine = new exports.PortfolioSearchEngine();
  for (const doc of CORPUS) {
    engine.add_document(doc.id, doc.title, doc.text);
  }
  wasmSearchIndex = engine;
  return wasmSearchIndex;
}

export function getLastSearchTelemetry() {
  return lastSearchTelemetry;
}

/**
 * Hybrid BM25 + substring search over the portfolio corpus.
 * Runs via compiled Rust/WebAssembly once booted (microsecond telemetry),
 * with transparent synchronous JS fallback in jsdom or prior to WASM ready.
 */
export function searchKnowledge(query, topK = 5) {
  const startUs = typeof performance !== "undefined" ? performance.now() * 1000 : 0;

  if (isWasmEngineReady()) {
    try {
      const engine = ensureWasmSearchIndex();
      if (engine) {
        const flat = engine.search_indices(String(query || ""), topK);
        const hits = [];
        for (let i = 0; i + 1 < flat.length; i += 2) {
          const docIdx = Math.round(flat[i]);
          const doc = CORPUS[docIdx];
          if (doc) {
            hits.push({ doc, score: flat[i + 1] });
          }
        }
        const elapsedUs =
          typeof performance !== "undefined"
            ? Math.max(1, Math.round(performance.now() * 1000 - startUs))
            : 0;
        lastSearchTelemetry = { backend: "rust-wasm", retrievalUs: elapsedUs };
        return hits;
      }
    } catch {
      wasmSearchIndex = null;
    }
  }

  const qTokens = tokenize(query);
  const rawLower = String(query || "").toLowerCase();
  const k1 = 1.4;
  const b = 0.72;
  const N = CORPUS.length;

  const scored = CORPUS.map((doc) => {
    let score = 0;
    for (const term of qTokens) {
      // Exact BM25 term score
      const f = doc.tf.get(term) || 0;
      if (f > 0) {
        const df = DF.get(term) || 0.5;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        const num = f * (k1 + 1);
        const den = f + k1 * (1 - b + (b * doc.len) / AVG_LEN);
        score += idf * (num / den);
      } else {
        // Partial prefix/substring match fallback for hyphenated or compound terms
        for (const [docTerm] of doc.tf) {
          if (docTerm.includes(term) || (term.length > 3 && term.includes(docTerm))) {
            score += 0.45;
            break;
          }
        }
      }
    }

    const titleLower = doc.title.toLowerCase();
    if (rawLower && titleLower.includes(rawLower)) {
      score += 4.0;
    } else {
      for (const t of qTokens) {
        if (titleLower.includes(t)) score += 1.25;
      }
    }

    return { doc, score };
  });

  const hits = scored
    .sort((a, bScore) => bScore.score - a.score)
    .slice(0, topK);

  const elapsedUs =
    typeof performance !== "undefined"
      ? Math.max(1, Math.round(performance.now() * 1000 - startUs))
      : 0;
  lastSearchTelemetry = { backend: "js-fallback", retrievalUs: elapsedUs };
  return hits;
}

export function getAllProjects() {
  return projects;
}

export function getAllExperience() {
  return experience;
}
