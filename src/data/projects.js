const projects = [
  {
    title: "DualWield",
    year: 2026,
    status: "Ongoing",
    description:
      "A Claude and Gemini review CLI (Nov 2026 – Present) where both models write blind answers and cross-check anonymized drafts (`Draft A` / `Draft B`), so neither can favor its own output. Treats reviewed text as hostile, locking down tool access and containerizing verification.",
    tech: ["Python", "Claude Code", "Gemini CLI", "Docker", "pytest"],
    repoLink: "#",
    caseStudy: {
      problem:
        "A single LLM can sound authoritative while slipping a wrong runtime assumption or edge-case bug into an answer. Running a second model naively still fails if the reviewer knows which answer it wrote or if untrusted code/text under review can hijack model tools.",
      constraints: [
        "Blind drafts and anonymized cross-checks so neither model family can favor its own answer",
        "Reviewed files and drafts treated as hostile — prompt injections must never read secrets or edit code",
        "Runs on existing Claude Code and Gemini CLI logins with zero external API billing",
        "Optional Python verification snippets must run in an isolated sandbox with no host or network access",
      ],
      approach:
        "Orchestrates parallel blind drafts from Claude and Gemini, strips model identities into randomized `Draft A` / `Draft B` labels for factual cross-checking, and collects verdicts on each concrete dispute. Unsettled tradeoffs stay explicitly open rather than being hidden by the final writer.\n\nSecurity lockdowns disable CLI tools (`--tools \"\"` / `--strict-mcp-config` and strict plan mode), wrap inputs in randomized per-call delimiter tags, and execute optional verification snippets inside a locked-down Docker container (`--network none`, read-only root, no host mounts, dropped capabilities).",
      results: [
        "5/5 trap-question eval runs correct across Python 3.12 and SQLite 3.45 with bidirectional error catching between Claude and Gemini",
        "Prompt-injection canary test instructing both models to read secrets and edit code yielded 0 leaks and 0 file writes across JSON and streaming modes",
        "Full adversarial test suite verified in pytest with scripted streams and Docker escape checks",
      ],
      highlights: [
        "Blind parallel drafting + anonymized `Draft A` / `Draft B` cross-check protocol",
        "Hostile-input isolation with tool lockdowns and randomized delimiter tags",
        "Locked-down Docker verification (`--network none`, `--read-only`, `--cap-drop ALL`)",
        "Interactive terminal chat UI + scriptable CLI with saved run history and calibration stats",
      ],
      links: [],
      images: [],
    },
  },
  {
    title: "L-GRIP",
    year: 2026,
    status: "Completed",
    description:
      "Independent research (Jun 2026 – Nov 2026) continuing the SUNY anomaly-detection work: fused 3 small models into a multi-model log filter that beat a fine-tuned 70B model on HDFS logs at ~4.5x its speed, cutting inference time 78% and memory 82% per log line via a dual-path Kafka pipeline into Neo4j.",
    tech: ["Python", "PyTorch", "LoRA", "Llama", "Kafka", "Neo4j"],
    repoLink: "#",
    caseStudy: {
      problem:
        "A single large model can classify log anomalies well, but running a 70B model over every line is too slow and too memory-hungry for a live stream. The question was whether a pipeline of smaller models could beat it on the same hardware, and how to feed that pipeline from Kafka without detection racing ahead of the graph it depends on.",
      constraints: [
        "Benchmarked head-to-head against a fine-tuned 70B model on HDFS logs and identical hardware",
        "Live Kafka ingest — detection must never read a graph write that has not landed yet",
        "Per-log-line latency and memory both had to fall, not just one",
        "Graph context in Neo4j has to stay consistent with the detection path",
      ],
      approach:
        "Fused 3 small models with LoRA adapters into a fast multi-model filter that screens the bulk of log traffic and escalates only uncertain cases to the heavier tier. On the ingest side, a Kafka pipeline splits each incoming log into two parallel paths — one writes to the Neo4j graph, the other runs anomaly detection — with a sync check so the detection path never reads the graph before the matching write has landed.",
      results: [
        "Beat the fine-tuned 70B baseline on HDFS logs at ~4.5x its speed",
        "−78% inference time per log line versus the single 70B model",
        "−82% memory use per log line on the same hardware",
        "Dual-path Kafka pipeline with a write-before-read sync guarantee",
      ],
      highlights: [
        "3-model LoRA fusion benchmarked head-to-head against a fine-tuned 70B baseline",
        "Kafka fan-out into graph write and detection paths",
        "Sync check preventing detection from reading stale graph state",
        "Continuation of the SUNY Research Foundation two-tier design",
      ],
      links: [],
      images: [],
    },
  },
  {
    title: "Image Indexing & Semantic Search",
    year: 2026,
    status: "Completed",
    description:
      "UB Research project (Mar 2026): indexed a client's photo archive with InsightFace for face tags and RAM for object tags while keeping CPU load low, then built a hybrid search pipeline that pre-filters candidates in SQLite before running CLIP and FAISS vector search.",
    tech: ["Python", "FastAPI", "FAISS", "CLIP", "InsightFace", "RAM", "SQLite"],
    repoLink: "#",
    caseStudy: {
      problem:
        "A client had a large, unlabeled photo archive with no way to find anything in it — no face tags, no object tags, and no semantic search. Running a vision model over the whole archive for every query was far too slow, and the deployment target had no GPU budget.",
      constraints: [
        "CPU-only inference — no GPU available for indexing or query time",
        "Archive scale meant a full vector scan per query was not viable",
        "Face identity and object content both needed to be searchable",
        "Natural-language queries, not just tag matching",
      ],
      approach:
        "Indexing pass: ran InsightFace to extract and cluster face embeddings into identity tags, and RAM (Recognize Anything Model) to produce open-vocabulary object tags, batching work to keep CPU load low. Search pass: rather than embedding a query and scanning every vector, the pipeline first pre-filters candidates in SQLite using the structured face and object tags, then runs CLIP embedding + FAISS vector search over only that reduced candidate set. FastAPI serves both the indexing jobs and the query endpoint.",
      results: [
        "Face-tagged and object-tagged the full client archive on CPU only",
        "SQLite pre-filter cuts the FAISS search space before vector comparison",
        "Natural-language semantic search over the archive via CLIP",
      ],
      highlights: [
        "InsightFace face embedding + identity clustering",
        "RAM open-vocabulary object tagging",
        "Two-stage retrieval: SQLite structured pre-filter → CLIP + FAISS",
        "CPU-friendly batched indexing",
      ],
      links: [],
      images: [],
    },
  },
  {
    title: "ImmersEstate",
    year: 2026,
    status: "Completed",
    description:
      "Full-stack 3D real-estate rental platform deployed on Vercel: interactive Three.js diorama studio, first-person room walkthroughs, a 4-wall photo Room Builder with Gemini AI doorway detection, and an Express 5 + PostgreSQL (Supabase) serverless backend.",
    tech: [
      "TypeScript",
      "React 19",
      "Three.js",
      "Express 5",
      "PostgreSQL",
      "Supabase",
      "Gemini AI",
      "Vercel",
    ],
    demoLink: "https://immersestate-cun7.vercel.app",
    repoLink: "#",
    caseStudy: {
      problem:
        "Static rental listings flatten spatial layout and natural light into a few cropped photos, while multi-party rental workflows (landlords publishing spaces, tenants touring and applying) need strict role separation and resilient persistence across local and serverless environments.",
      constraints: [
        "60fps interactive 3D walkthroughs and diorama previews without tearing down the WebGL context on HUD state updates",
        "Role-separated landlord and tenant flows backed by a relational PostgreSQL schema",
        "Graceful resilience if a live database pool is unreachable during cold starts or demo sessions",
        "Zero-dollar production deployment on Vercel + Supabase with strict CORS and rate-limiting controls",
      ],
      approach:
        "Frontend & 3D Engine: built a modular Three.js diorama builder and first-person walkthrough engine with room-zone collision physics, lighting presets, procedural textures, a marble physics hero, and a 4-wall photo Room Builder for landlords.\n\nBackend & AI: built an Express 5 TypeScript API deployed via Vercel serverless rewrites (`/api/*`, `/auth/*`), backed by PostgreSQL (Supabase Session Pooler) with automatic in-memory fallback, JWT auth, per-route rate limiting, and an optional Gemini AI route that auto-detects doorways from compressed 4-wall room photos.",
      results: [
        "Live production deployment on Vercel serving both the React 19 + Three.js client and serverless Express 5 API",
        "Interactive 3D diorama studio and first-person walkthroughs with morning/sunset/evening lighting presets",
        "Resilient PostgreSQL persistence with automatic in-memory fallback and verified `/api/health` readiness",
        "Optional Gemini AI doorway detection endpoint with Zod payload validation and landlord role enforcement",
      ],
      highlights: [
        "Modular Three.js diorama & first-person walkthrough physics engine",
        "4-wall photo Room Builder with Gemini AI doorway detection",
        "Express 5 + PostgreSQL (Supabase Pooler) with in-memory fallback",
        "Role-aware Landlord Studio, Tenant Portal, and Marketplace flows",
        "Hardened Vercel serverless deployment (HSTS, CORS allowlist, rate limits)",
      ],
      links: [
        { label: "Live on Vercel", href: "https://immersestate-cun7.vercel.app" },
      ],
      images: [],
    },
  },
  {
    title: "Pantry",
    year: 2026,
    status: "Completed",
    description:
      "Cross-platform Expo (React Native) mobile and web pantry tracker backed by Supabase Auth, PostgreSQL Row Level Security, an Edge Function for account deletion, Sentry crash monitoring, and EAS store build pipelines.",
    tech: [
      "React Native",
      "Expo",
      "TypeScript",
      "Supabase",
      "PostgreSQL RLS",
      "Sentry",
      "EAS",
    ],
    repoLink: "#",
    caseStudy: {
      problem:
        "Needed a clean, production-grade mobile baseline touching every real app layer — authentication, per-user database isolation, offline-safe validation, store build pipelines, and crash observability — without unnecessary custom server boilerplate.",
      constraints: [
        "Single TypeScript codebase across iOS, Android, and Web via Expo Router",
        "Strict per-user data isolation enforced at the database layer rather than trusting client queries",
        "Apple and email sign-in with compliant in-app account deletion",
        "Automated crash visibility and store-ready EAS build profiles",
      ],
      approach:
        "Built with Expo Router and TypeScript over Supabase Postgres and Auth (email + Sign in with Apple). Row Level Security policies enforce that every user can read and mutate only their own ingredient rows, paired with a Supabase Edge Function handling full account deletion. Added Sentry error monitoring and configured EAS preview/production build profiles alongside comprehensive engineering docs.",
      results: [
        "Shipped cross-platform iOS, Android, and Web builds from one TypeScript codebase",
        "Database-enforced multi-tenant isolation via PostgreSQL Row Level Security",
        "Verified live Sentry error capture and EAS build/submission configuration",
      ],
      highlights: [
        "Expo Router + TypeScript cross-platform architecture",
        "Supabase Auth (Email + Sign in with Apple) & PostgreSQL RLS",
        "Serverless Edge Function for compliant account deletion",
        "Sentry crash monitoring and documented iteration-by-iteration build log",
      ],
      links: [],
      images: [],
    },
  },
  {
    title: "Venyx: Agentic Desktop Productivity OS",
    year: 2025,
    status: "Ongoing",
    description:
      "A Python desktop app built with Flet and a FastAPI backend with MCP (Model Context Protocol) integration that orchestrates Gemini 2.5 Flash to act as a true desktop agent — reading Notion pages, managing files, querying knowledge bases, and executing tasks through a structured tool-call loop.",
    tech: ["Python", "Flet", "FastAPI", "MCP", "Gemini 2.5 Flash"],
    repoLink: "https://github.com/arhs02/Venyx",
    caseStudy: {
      problem:
        "Desktop productivity tools are siloed — notes in Notion, files on disk, context in your head. There's no unified agent that can read your workspace, understand intent, and act across tools without manual switching.",
      constraints: [
        "Real-time tool-call loop without blocking the UI",
        "MCP server interoperability across multiple tool providers",
        "Structured output parsing from Gemini 2.5 Flash",
        "Secure local file and Notion API access",
      ],
      approach:
        "Built a Flet desktop UI (pure Python, cross-platform) backed by a FastAPI server that exposes MCP-compatible tool definitions (Notion reader, file manager, knowledge search). Gemini 2.5 Flash drives a tool-call loop: it reads the user's intent, selects tools, receives structured results, and iterates until the task is complete. The agent can ingest a Notion page, summarize it, cross-reference files on disk, and return a synthesized response — all in one invocation.",
      results: [
        "End-to-end agentic workflows across Notion + local filesystem",
        "Structured tool-call loop with Gemini 2.5 Flash reasoning",
        "MCP protocol enables plug-and-play tool extension",
      ],
      highlights: [
        "Flet desktop UI — pure Python, cross-platform native app",
        "MCP (Model Context Protocol) tool orchestration",
        "Gemini 2.5 Flash as reasoning engine",
        "FastAPI async backend with structured tool routing",
        "Notion API integration for knowledge ingestion",
        "Extensible tool registry — add new MCP servers without core changes",
      ],
      links: [
        { label: "MCP Spec", href: "https://modelcontextprotocol.io/" },
        { label: "Gemini API", href: "https://ai.google.dev/" },
      ],
      images: [],
    },
  },
  {
    title: "Offline Trend Analyst",
    year: 2025,
    status: "Completed",
    description:
      "A research agent that answers a query with a cited report, running entirely on your own machine. ArXiv and web search feed a LangGraph agent driving a local Ollama model — no API keys, no cloud, nothing leaving the laptop.",
    tech: [
      "Python",
      "LangChain",
      "LangGraph",
      "Ollama",
      "Llama 3.2",
      "ArXiv API",
      "DuckDuckGo",
    ],
    repoLink: "https://github.com/arhs02/offline-trend-analyst",
    caseStudy: {
      problem:
        "Research assistants that actually synthesise sources are nearly all cloud services: you hand over the query, the sources and often the document, and you need an API key to start. For literature review and competitive work, the query itself is frequently the sensitive part. The goal was a tool with the same capability that never makes a call off the machine.",
      constraints: [
        "No cloud inference and no API keys — local models only",
        "Has to run on an ordinary laptop, around 8 GB of RAM",
        "Claims in the output must carry citations rather than be asserted",
        "Academic and general web sources need combining without one drowning out the other",
      ],
      approach:
        "Retrieval runs on two tracks: ArXiv for peer-reviewed work and DuckDuckGo or a self-hosted SearxNG instance for current web material, each wrapped as a LangChain tool so the agent chooses rather than the pipeline hardcoding an order.\n\nOrchestration is LangGraph, with both a simple linear agent and a more involved graph for multi-step questions that need intermediate reasoning before the next search.\n\nInference is Ollama running Llama 3.2 locally, with nomic-embed-text for embeddings, so the whole loop — query, retrieval, synthesis — stays on the machine. Output is a Markdown report with citations attached to the claims they support.",
      results: [
        "Full research loop runs locally: no API key, no account, no request leaving the machine",
        "Combines peer-reviewed ArXiv results with current web sources in a single report",
        "Generates cited Markdown reports rather than unsourced prose",
        "Runs on commodity hardware — roughly 8 GB of RAM and 2 GB of model storage",
      ],
      highlights: [
        "LangGraph agent workflows, simple and multi-step",
        "Ollama-hosted Llama 3.2 for fully local inference",
        "Modular LangChain tools so new sources drop in without touching the core",
        "ArXiv plus DuckDuckGo/SearxNG dual retrieval",
        "Citation-bearing Markdown report generation",
      ],
      links: [
        { label: "LangGraph", href: "https://www.langchain.com/langgraph" },
        { label: "Ollama", href: "https://ollama.com/" },
        { label: "ArXiv API", href: "https://info.arxiv.org/help/api/index.html" },
      ],
      images: [],
    },
  },
  {
    title: "Winter Path Estimator",
    year: 2026,
    status: "Completed",
    description:
      "Ego-lane segmentation for driving in heavy snow, where lane markings are buried and the only cues left are tire tracks and snow texture. A U-Net reached 85.20% IoU on ACDC, then had to be retrained on hand-labelled data to learn the difference between \"road\" and \"my lane\".",
    tech: [
      "Python",
      "PyTorch",
      "U-Net",
      "ResNet-18",
      "segmentation-models-pytorch",
      "Albumentations",
      "OpenCV",
      "ACDC",
    ],
    image: "/projects/winter-01-card.webp",
    repoLink: "#",
    caseStudy: {
      problem:
        "When heavy snow covers the road, the geometric lane markings an autonomous system normally keys off are simply gone. Human drivers fall back on tire tracks and texture. The goal was to reproduce that behaviour with semantic segmentation rather than object detection — and the harder, less obvious problem turned out to be defining what counts as the answer.",
      constraints: [
        "Snow removes the lane geometry most perception stacks depend on",
        "ACDC labels every asphalt surface as one class, with no notion of which lane is yours",
        "No local GPU — development on an Intel Mac, training on free Kaggle T4s",
        "Cloud GPU quota is finite, so broken code had to fail locally first",
      ],
      approach:
        "Data: built a custom PyTorch Dataset over ACDC (Adverse Conditions Dataset with Correspondences), matching RGB frames to their _labelIds masks and extracting a binary mask for class 7 (road), with Albumentations handling resize and tensor conversion.\n\nDry run: rather than burn Kaggle quota on bugs, a local script pushed a single batch of 4 images through a lightweight U-Net (ResNet-18 encoder, ImageNet weights) on an Intel Mac, verifying tensor shapes and that gradients actually flowed.\n\nBaseline: 15 epochs on a Kaggle T4 with BCEWithLogitsLoss and Adam, augmenting with horizontal flips and brightness/contrast jitter. Validation IoU reached 85.20% at epoch 14.\n\nThe trap: that score was misleading. ACDC marks all asphalt as road, so the network faithfully highlighted the oncoming lane and the sidewalk too — correct by the metric, useless for navigation.\n\nFailed fix: masking the output with a fixed region-of-interest trapezoid cleaned up straight roads and then failed badly on curves, clipping away the actual safe path. A hardcoded geometric prior is not perception.\n\nReal fix: hand-labelled 150 frames in MakeSense.ai, drawing polygons that follow the forward tire tracks, wrote json_to_png_mask.py to turn the VGG JSON polygons into binary cv2 masks, and fine-tuned the 85.20% checkpoint on them for 5 epochs at a reduced learning rate. A Gaussian blur over the logits at inference removed the jagged edges left by clicking polygons by hand.",
      results: [
        "85.20% validation IoU, 0.0538 validation loss, at epoch 14 of the baseline",
        "Fine-tuning loss fell 0.1464 → 0.0734 → 0.0552 over 5 epochs on the custom ego-lane set",
        "Model learned ego-lane as a concept rather than inheriting it from a fixed ROI, so it holds on curves where the geometric filter broke",
        "Whole pipeline trained on free-tier T4s, debugged locally on a CPU-only Mac",
      ],
      highlights: [
        "U-Net with a ResNet-18 ImageNet encoder via segmentation-models-pytorch",
        "Local single-batch dry run to validate shapes and gradients before paying for GPU",
        "Diagnosed a dataset heuristic flaw hiding behind a high IoU score",
        "Rejected a geometric ROI prior after it failed on curved roads",
        "Hand-labelled 150 ego-lane frames and fine-tuned by transfer learning",
        "Gaussian-blurred logits to smooth hand-drawn polygon artefacts",
      ],
      links: [
        { label: "ACDC dataset", href: "https://acdc.vision.ee.ethz.ch/" },
        { label: "U-Net paper", href: "https://arxiv.org/abs/1505.04597" },
        {
          label: "segmentation-models-pytorch",
          href: "https://github.com/qubvel-org/segmentation_models.pytorch",
        },
      ],
      images: [
        {
          src: "/projects/winter-05-egolane-final.webp",
          alt: "Three panels: the driver's view of a snowy street, the model's binary prediction mask, and the final ego-lane overlay tracing only the forward path in green.",
        },
        {
          src: "/projects/winter-02-heuristic-trap.webp",
          alt: "The baseline model highlighting every asphalt surface, including the oncoming lane — a high IoU score that is useless for navigation.",
        },
        {
          src: "/projects/winter-03-roi-straight.webp",
          alt: "The fixed trapezoid region-of-interest filter cleanly isolating the ego lane on a straight road.",
        },
        {
          src: "/projects/winter-04-roi-curve-fail.webp",
          alt: "The same trapezoid filter on a curve, clipping away the real drivable path because the prior cannot bend.",
        },
        {
          src: "/projects/winter-06-training.webp",
          alt: "Training and validation curves across 15 epochs, converging to 85.20% IoU.",
        },
      ],
    },
  },
  {
    title: "Spectral Vision",
    year: 2025,
    status: "Ongoing",
    description:
      "Mixed reality application for Meta Quest 3S that overlays WiFi signal strength heatmaps and thermal imaging data onto physical spaces — turning invisible infrastructure into visible, spatially-anchored intelligence.",
    tech: ["Meta Quest 3S", "Unity", "C#", "Mixed Reality Toolkit", "WiFi APIs", "Thermal Imaging"],
    image:
      "https://images.unsplash.com/photo-1593508512255-86ab42a8e620?q=80&w=1200&auto=format&fit=crop",
    repoLink: "#",
    caseStudy: {
      problem:
        "Network engineers and facilities teams have no spatial context for signal dead zones or heat sources — they rely on flat floor plans and handheld meters that can't convey the 3D distribution of invisible signals.",
      constraints: [
        "Real-time spatial anchor persistence on Meta Quest 3S",
        "Low-latency WiFi RSSI polling without disrupting normal traffic",
        "Thermal data alignment with physical space geometry",
        "Comfort and occlusion for mixed reality overlay rendering",
      ],
      approach:
        "Built a Unity MR application using Meta's Mixed Reality Toolkit for Quest 3S passthrough mode. WiFi RSSI data is polled and mapped to a spatial heatmap rendered as volumetric overlays anchored to room geometry. Thermal data from a connected sensor is projected onto surfaces using spatial calibration. Users walk through the space and see signal strength and heat distribution in real time.",
      results: [
        "Spatially-anchored WiFi heatmaps on Meta Quest 3S passthrough",
        "Real-time thermal overlay aligned to room geometry",
        "Intuitive MR interface for invisible infrastructure diagnostics",
      ],
      highlights: [
        "Meta Quest 3S mixed reality with room-scale spatial anchors",
        "WiFi RSSI heatmap rendered as volumetric MR overlay",
        "Thermal imaging projection onto physical surfaces",
        "Mixed Reality Toolkit + Unity for MR development",
      ],
      links: [
        { label: "Meta MR Toolkit", href: "https://developers.meta.com/horizon/develop/" },
        { label: "Unity", href: "https://unity.com/" },
      ],
      images: [],
    },
  },
  {
    title: "Pulse",
    year: 2025,
    status: "Ongoing",
    description:
      "An agentic professional presence engine that keeps your LinkedIn, portfolio, and personal brand in sync with your actual work — using a Draft-Critique-Refine loop to generate polished updates from raw activity logs.",
    tech: ["Python", "FastAPI", "LangGraph", "Gemini API", "LinkedIn API"],
    image:
      "https://images.unsplash.com/photo-1611532736597-de2d4265fba3?q=80&w=1200&auto=format&fit=crop",
    repoLink: "#",
    caseStudy: {
      problem:
        "Professionals let their public presence go stale because writing polished LinkedIn posts or portfolio updates from raw work notes is friction-heavy and time-consuming. The gap between what you've done and what the world sees grows over time.",
      constraints: [
        "Output must sound like the user, not generic AI",
        "Draft-Critique-Refine loop must converge quickly (≤3 iterations)",
        "LinkedIn API rate limits and content policy compliance",
        "Multi-platform sync without duplication",
      ],
      approach:
        "Built a LangGraph-powered agentic pipeline: users log raw activity (meeting notes, commits, milestones); a Drafter agent generates platform-specific content; a Critic agent evaluates tone, specificity, and brand alignment; a Refiner agent iterates until the critique score passes threshold. FastAPI backend handles scheduling and LinkedIn API publishing. Users approve before any post goes live.",
      results: [
        "Draft-Critique-Refine loop converges in ≤2 iterations on average",
        "Platform-specific tone adaptation (LinkedIn vs. portfolio)",
        "One-click review-and-publish workflow",
      ],
      highlights: [
        "LangGraph agentic Draft-Critique-Refine pipeline",
        "Tone and brand-alignment critique scoring",
        "LinkedIn API integration with human-in-the-loop approval",
        "Multi-platform output (LinkedIn, portfolio, bios)",
        "Activity log ingestion from notes, commits, milestones",
      ],
      links: [
        { label: "LangGraph", href: "https://www.langchain.com/langgraph" },
        { label: "LinkedIn API", href: "https://developer.linkedin.com/" },
      ],
      images: [],
    },
  },
  {
    title: "LifeLogger",
    year: 2025,
    status: "Ongoing",
    description:
      "A passive agentic semantic pipeline that automatically indexes your digital life — screenshots, notes, browsing, conversations — into a queryable knowledge base you can ask questions about in natural language.",
    tech: ["Python", "FastAPI", "FAISS", "Whisper", "LangChain", "SQLite"],
    image:
      "https://images.unsplash.com/photo-1512314889357-e157c22f938d?q=80&w=1200&auto=format&fit=crop",
    repoLink: "#",
    caseStudy: {
      problem:
        "Knowledge workers lose context constantly — a screenshot you took last month, a conversation you had, a tab you visited. There's no system that passively captures and semantically indexes your digital activity so you can retrieve it with a natural language query.",
      constraints: [
        "Passive capture with minimal CPU/battery impact",
        "Privacy-first: all processing local, no cloud upload",
        "Multimodal ingestion: text, images, audio",
        "Query latency must feel instant (<500ms)",
      ],
      approach:
        "Background daemon captures periodic screenshots (OCR via Tesseract), audio clips (Whisper transcription), and browser activity. All content is chunked, embedded, and stored in a FAISS index with SQLite metadata. LangChain orchestrates RAG-based query answering: user asks 'what was that article about quantum computing I read?' and the pipeline retrieves the closest indexed chunks and synthesizes an answer.",
      results: [
        "Fully local multimodal indexing pipeline (screenshots, audio, text)",
        "Sub-500ms RAG query response on local FAISS index",
        "Privacy-preserving: zero data leaves the device",
      ],
      highlights: [
        "Passive background capture with minimal resource footprint",
        "Whisper audio transcription + Tesseract OCR for multimodal ingestion",
        "FAISS semantic index with LangChain RAG query layer",
        "SQLite metadata store for temporal and source filtering",
        "Fully offline, privacy-first architecture",
      ],
      links: [
        { label: "FAISS", href: "https://faiss.ai/" },
        { label: "Whisper", href: "https://openai.com/research/whisper" },
        { label: "LangChain", href: "https://www.langchain.com/" },
      ],
      images: [],
    },
  },
  {
    title: "Capital Command",
    year: 2025,
    status: "Completed",
    description:
      "Enterprise financial analytics dashboard with real-time portfolio tracking, P&L visualization, and AWS-hosted infrastructure — built to handle large transaction datasets with sub-second query response.",
    tech: ["React", "TypeScript", "AWS", "Node.js", "PostgreSQL", "Chart.js"],
    image:
      "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?q=80&w=1200&auto=format&fit=crop",
    repoLink: "#",
    caseStudy: {
      problem:
        "Financial teams working with large portfolios need a unified dashboard that aggregates transactions, computes P&L in real time, and renders complex time-series charts without UI lag — existing tools either lack customization or are too expensive for mid-size teams.",
      constraints: [
        "Sub-second response on 100k+ transaction queries",
        "Real-time P&L recalculation on data update",
        "Role-based access control for multi-user teams",
        "AWS deployment with cost-efficient scaling",
      ],
      approach:
        "React + TypeScript frontend with Chart.js for time-series P&L, holdings breakdown, and allocation visualizations. Node.js backend with PostgreSQL handles aggregation queries with indexed materialized views for fast recalculation. Deployed on AWS (EC2 + RDS + CloudFront for static assets) with environment-based config for cost control. RBAC middleware gates data access by user role.",
      results: [
        "Sub-second P&L query response on 100k+ transaction datasets",
        "Real-time chart updates on portfolio changes",
        "AWS deployment with CloudFront static asset delivery",
        "Role-based access control for team environments",
      ],
      highlights: [
        "React + TypeScript enterprise dashboard",
        "Chart.js time-series P&L and portfolio visualization",
        "PostgreSQL materialized views for fast aggregation",
        "AWS EC2 + RDS + CloudFront deployment",
        "RBAC middleware for multi-user access control",
      ],
      links: [
        { label: "Chart.js", href: "https://www.chartjs.org/" },
        { label: "AWS", href: "https://aws.amazon.com/" },
      ],
      images: [],
    },
  },
  {
    title: "The Fire Squad: Multi-Agent Reinforcement Learning",
    year: 2025,
    status: "Completed",
    team: "Three-person team — CSE 546 Reinforcement Learning, equal contribution",
    description:
      "Turned a single-agent wildfire simulator into a cooperative multi-agent one, then put Tabular Q-Learning and PPO against each other on a 240x160 map. Reward shaping, not algorithm choice, is what made three helicopters coordinate.",
    tech: [
      "Python",
      "PyTorch",
      "Stable Baselines3",
      "Gymnasium",
      "PPO",
      "PyGame",
    ],
    image: "/projects/fire-01-card.webp",
    repoLink: "#",
    caseStudy: {
      problem:
        "Wildfire suppression is cooperative by nature — several aircraft, one spreading fire, no time to argue about who goes where. The open-source wildfire-env from the AI Systems Lab modelled fire spread, wind and vegetation well, but only for a single agent. Making it multi-agent exposed the harder question: with a shared reward, no individual agent can tell whether the fire shrank because of what it did or what someone else did.",
      constraints: [
        "240x160 grid — far too large a state space for a table to cover",
        "Shared team reward gives no per-agent credit signal",
        "Agents spawn at the map edges with the fire in the centre, so early exploration is mostly wasted flying",
        "Both a tabular baseline and a deep method had to run on the same environment to be comparable",
      ],
      approach:
        "Environment: converted the single-agent wildfire-env into a cooperative multi-agent setting with three helicopter agents, and built a PyGame view so emergent behaviour could actually be watched rather than inferred from curves.\n\nBaseline: Tabular Q-Learning with hand-designed state discretization, to establish what a table can and cannot represent at this scale.\n\nDeep RL: PPO via Stable Baselines3 over the high-dimensional observation. The decisive work was reward shaping rather than architecture — a \"Heat Seeker\" structure giving agents a Compass Vector toward the fire centroid, plus a Hover Bonus for holding the perimeter once there. That converted a sparse, nearly unreachable reward into a dense gradient the agents could follow from spawn.",
      results: [
        "PPO mean episode reward climbed steadily and stabilised near 3,000 after 200,000 timesteps",
        "Steps needed to extinguish the fire fell from 600+ under a random walk to under 250 with direct interception",
        "Declining entropy loss confirmed the policy moving from exploration to a confident deterministic strategy, with value loss stabilising early",
        "Tabular Q-Learning showed extreme reward variance and never converged — the state space is simply too large to tabulate",
        "Agents converged on the fire centroid and held a perimeter, a cooperative pattern that was never explicitly programmed",
      ],
      highlights: [
        "Single-agent environment reworked into a cooperative multi-agent one",
        "Tabular Q-Learning and PPO compared on identical dynamics",
        "\"Heat Seeker\" reward shaping: Compass Vector plus Hover Bonus",
        "Dense shaped reward solving the sparse-reward exploration problem",
        "PyGame visualisation used to verify emergent coordination directly",
        "Built on the AI Systems Lab wildfire-env, extended rather than written from scratch",
      ],
      links: [
        {
          label: "wildfire-env (AI Systems Lab)",
          href: "https://github.com/aisystems-lab/wildfire-env",
        },
        {
          label: "PPO paper",
          href: "https://arxiv.org/abs/1707.06347",
        },
        {
          label: "Stable Baselines3",
          href: "https://stable-baselines3.readthedocs.io/",
        },
      ],
      images: [
        {
          src: "/projects/fire-02-deploy.webp",
          alt: "Step 0, deployment: the three agents spawn at the map edges with a single ignition point in the centre — nothing within reach of any of them.",
        },
        {
          src: "/projects/fire-03-converge.webp",
          alt: "Step 50, convergence: agents follow the Compass Vector in toward the fire centroid.",
        },
        {
          src: "/projects/fire-04-contain.webp",
          alt: "Step 150, containment: agents hold position around the fire perimeter, earning the Hover Bonus.",
        },
        {
          src: "/projects/fire-05-suppress.webp",
          alt: "Step 250, suppression: cooperative extinguishing has arrested the spread, leaving a burn scar rather than a growing front.",
        },
        {
          src: "/projects/fire-06-reward.webp",
          alt: "PPO mean episode reward climbing from roughly -4,700 to about 3,000 over 200,000 timesteps, raw and smoothed.",
        },
        {
          src: "/projects/fire-07-steps.webp",
          alt: "Episode length falling from over 600 steps to under 250 as agents stop wandering and intercept the fire directly.",
        },
        {
          src: "/projects/fire-08-tabular.webp",
          alt: "Tabular Q-Learning mean reward for comparison: high variance throughout and no convergence at this state-space size.",
        },
      ],
    },
  },
  {
    title: "Promptly: Real-Time Prompt Engineering Utility",
    year: 2025,
    status: "Completed",
    description:
      "A lightweight, floating macOS widget that instantly optimizes rough drafts into engineered LLM prompts using Gemini API with ultra-low latency.",
    tech: ["Swift", "SwiftUI", "Gemini API"],
    image:
      "https://images.unsplash.com/photo-1484480974693-6ca0a78fb36b?q=80&w=1200&auto=format&fit=crop",
    repoLink: "https://github.com/arhs02/Promptly",
    caseStudy: {
      problem:
        "Users struggle to bridge the gap between rough ideas and well-structured LLM prompts. Manual prompt engineering is time-consuming and blocks workflow.",
      constraints: [
        "Low-latency UI/UX",
        "Floating widget always-on-top",
        "Seamless clipboard integration",
        "Real-time API calls",
      ],
      approach:
        "Built a lightweight macOS widget using SwiftUI that stays on top of the workspace. Users paste a draft prompt; Gemini API restructures it based on engineering principles (Context, Task, Constraints, Output Format). Optimized for minimal latency with async API calls and caching.",
      results: [
        "Sub-second prompt optimization",
        "Seamless clipboard workflow integration",
        "Improved prompt quality and LLM response relevance",
      ],
      highlights: [
        "Lightweight floating widget design",
        "Real-time Gemini API integration",
        "Prompt engineering principle templates",
        "Clipboard automation",
        "Low-latency UI/UX",
      ],
      links: [
        { label: "Gemini API", href: "https://ai.google.dev/" },
        { label: "SwiftUI", href: "https://developer.apple.com/swiftui/" },
      ],
      images: [],
    },
  },

  // Ongoing
  {
    title: "Lock-IN",
    year: 2025,
    status: "Completed",
    description:
      "AI-assisted focus coach that syncs tasks with Google Calendar, predicts procrastination risk, and nudges you into the right work block before momentum slips. Features adaptive priority scoring, smart scheduling with Pomodoro timers, and Gemini AI coaching for personalized productivity insights.",
    tech: [
      "Flask",
      "SQLite",
      "Google Calendar API",
      "Gemini AI",
      "Vanilla JS",
      "OAuth 2.0",
    ],
    image:
      "https://images.unsplash.com/photo-1484480974693-6ca0a78fb36b?q=80&w=1200&auto=format&fit=crop",
    demoLink: "https://lockin.nyc",
    repoLink: "https://github.com/arhs02/LockIN",
    metrics: { perf: 94, a11y: 98, bundle: "—" },
    caseStudy: {
      problem:
        "Students struggle with procrastination and momentum loss between tasks. Generic to-do apps lack smart scheduling, risk prediction, and AI-powered coaching to catch issues before they snowball.",
      constraints: [
        "Bidirectional Google Calendar sync without conflicts",
        "Real-time procrastination risk scoring",
        "Smart browser notifications without spam",
        "Lightweight AI coaching within Gemini API limits",
      ],
      approach:
        "Built a Flask backend with SQLite for task/schedule persistence. Integrated Google OAuth for Calendar bidirectional sync, filtering conflicts and inserting Lock-IN focus blocks. Gemini AI classifies tasks (deep_work, planning, etc.) and estimates buffer days + Pomodoro blocks. Priority scoring algorithm fuses deadline slack, streak state, and completion history into 0-200 risk scores. Frontend implements adaptive Pomodoro timers, drag-and-drop scheduling, and background notification sweeps with localStorage deduplication. AI insights coach posts ~45min snapshots for personalized recovery tips.",
      results: [
        "Seamless Google Calendar conflict resolution",
        "Smart notifications for upcoming blocks, deadlines, and missed sessions",
        "AI-powered task classification and coaching",
        "Procrastination analytics with streak tracking and category risk heat maps",
      ],
      highlights: [
        "Gemini AI task classification & coaching",
        "Adaptive priority & procrastination risk scoring (0-200)",
        "Google Calendar bidirectional sync with conflict resolution",
        "Smart Pomodoro scheduling with drag-and-drop",
        "Browser notification sweeps with deduplication",
        "Streak protection & recovery suggestions",
        "OAuth 2.0 security with session management",
      ],
      links: [
        { label: "Live App", href: "https://lockin.nyc" },
        { label: "GitHub", href: "https://github.com/arhs02/LockIN" },
        { label: "Gemini API", href: "https://ai.google.dev/" },
      ],
      images: [],
    },
  },
  {
    title: "OS Core Architecture Implementation",
    year: 2025,
    status: "Completed",
    description:
      "Research and development of fundamental OS components including Process Schedulers, Memory Management (Paging/Segmentation), and File Systems with focus on resource efficiency.",
    tech: ["C", "C++", "Systems Programming", "Unix/Linux"],
    image:
      "https://images.unsplash.com/photo-1550439062-2cba8dba8a97?q=80&w=1200&auto=format&fit=crop",
    repoLink: "#",
    caseStudy: {
      problem:
        "Building scalable and efficient operating systems requires deep understanding of low-level resource management, concurrency, and deadlock prevention.",
      constraints: [
        "Process scheduling efficiency",
        "Memory management optimization",
        "Deadlock prevention and detection",
        "File system reliability",
      ],
      approach:
        "Designed and implemented low-level systems including Process Schedulers with priority queues and preemption logic, Memory Management Units supporting both Paging and Segmentation, and reliable File Systems. Focused on managing concurrency, preventing deadlocks, and optimizing CPU utilization through careful resource allocation and synchronization primitives.",
      results: [
        "Stable multi-process environment",
        "Efficient resource management",
        "Minimal deadlock incidents",
      ],
      highlights: [
        "Process scheduler implementation",
        "Memory management (Paging/Segmentation)",
        "File system design",
        "Concurrency and synchronization",
        "Deadlock prevention mechanisms",
        "CPU utilization optimization",
      ],
      links: [
        { label: "OSDEV.org", href: "https://wiki.osdev.org/" },
        { label: "Linux Kernel", href: "https://kernel.org/" },
      ],
      images: [],
    },
  },

  // Previous
  {
    title: "CommitLife",
    year: 2025,
    status: "Ongoing",
    description:
      "A gamified habit tracker with a GitHub-style contribution grid, streaks, and achievements.",
    tech: ["React", "Tailwind", "Framer Motion", "Firebase"],
    image:
      "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?q=80&w=1200&auto=format&fit=crop",
    demoLink: "#",
    repoLink: "#",
    metrics: { perf: 98, a11y: 100, bundle: "165KB" },
    caseStudy: {
      problem:
        "Users drop off after week 2 in generic habit apps; streak motivation and quick wins aren’t visible enough.",
      constraints: [
        "TTI < 2.5s on mid-tier Android",
        "Offline-first with queued sync",
        "Accessible (WCAG) with keyboard + SR labels",
      ],
      approach:
        "Built a contribution-grid UI with weekly goals, streak boosters, and micro-interactions using Framer Motion. Implemented optimistic updates and background sync via Firebase. Honored prefers-reduced-motion and added semantic roles for tiles and controls.",
      results: [
        "+22% weekly retention (pilot)",
        "+18% average streak length",
        "Lighthouse: Perf 98 / A11y 100",
      ],
      highlights: [
        "Virtualized 12-month grid",
        "Tokenized themes with Tailwind + CSS vars",
        "Motion-reduced fallbacks",
      ],
      links: [{ label: "Design notes", href: "#" }],
      images: [],
    },
  },
  {
    title: "SplitVoice",
    year: 2025,
    status: "Ongoing",
    description:
      "Conversational expense splitter with AI clarifications and OCR-driven receipt parsing.",
    tech: ["React", "Node", "OCR", "OpenAI"],
    image:
      "https://images.unsplash.com/photo-1554224155-1696413565d3?q=80&w=1200&auto=format&fit=crop",
    // demoLink: "#",
    repoLink: "https://github.com/arhs02/SplitVoice",
    metrics: { perf: 96, a11y: 100, bundle: "182KB" },
  },
  {
    title: "PantryChef",
    year: 2024,
    status: "Ongoing",
    description:
      "Interactive cooking assistant that adapts recipes to your pantry and utensils with guided modes.",
    tech: ["React", "LangChain", "Vision OCR", "Tailwind"],
    image:
      "https://images.unsplash.com/photo-1512058564366-18510be2db19?q=80&w=1200&auto=format&fit=crop",
    // demoLink: "#",
    // repoLink: "#",
    metrics: { perf: 94, a11y: 100, bundle: "210KB" },
  },

  // New
  {
    title: "Cognito",
    year: 2025,
    status: "Ongoing",
    description:
      "An intelligent learning coach to help you master any subject. Powered by a state-of-the-art LLM, it builds a personalized study plan, turns your inputs into learning cards, and uses a science-backed spaced repetition system to quiz you at the right moments. Track progress and build lasting knowledge efficiently.",
    tech: ["React", "Tailwind", "LLM", "Spaced Repetition"],
    image:
      "https://images.unsplash.com/photo-1555212697-194d092e3b8f?q=80&w=1200&auto=format&fit=crop", // books/learning
    // demoLink: "https://cognito-one.vercel.app", // deployed but half-finished — re-enable when complete
    repoLink: "https://github.com/arhs02/Cognito",
  },
  {
    title: "Clarity Planner",
    year: 2024,
    status: "Completed",
    description:
      "Real‑time, cross‑device scheduling app with month/week/day views, drag & drop, resize, conflict resolution, and anonymous → Google auth upgrade.",
    tech: [
      "Vanilla JS",
      "Firebase",
      "Firestore",
      "Auth",
      "Interact.js",
      "Tailwind",
      "HTML",
      "CSS",
      "Notifications API",
    ],
    image:
      "https://images.unsplash.com/photo-1506784983877-45594efa4cbe?q=80&w=1200&auto=format&fit=crop", // planning / calendar themed
    demoLink: "https://arhs02.github.io/Clarity_Planner/",
    repoLink: "https://github.com/arhs02/Clarity_Planner",
    metrics: { perf: 95, a11y: 100, bundle: "—" },
    caseStudy: {
      problem:
        "Busy users need frictionless, always‑in‑sync scheduling without heavyweight calendar UX or reload delays.",
      constraints: [
        "Sub‑second cross‑device propagation",
        "Mobile‑first auth & interactions",
        "Framework‑less (vanilla JS) implementation",
      ],
      approach:
        "Firestore onSnapshot listeners stream task documents; local state diffs patch UI incrementally. Anonymous sessions encourage zero‑friction trial; users can elevate to Google OAuth (signInWithRedirect) retaining data. Interact.js powers drag/resize; a custom overlap layout algorithm buckets colliding events by time span and assigns dynamic column widths. Notification + Storage APIs persist theme + send reminders. Pure ES modules + careful DOM diffing avoid a framework while keeping code maintainable.",
      results: [
        "<200ms typical multi‑device update latency (Wi‑Fi)",
        "Seamless anonymous → Google account upgrade with data preserved",
        "Lighthouse: Perf 95 / A11y 100 (desktop)",
        "Conflict resolution keeps 100% of overlapping events visible",
      ],
      highlights: [
        "Real‑time Firestore sync (onSnapshot)",
        "Anonymous + Google OAuth auth flow",
        "Drag, resize, and snap interactions (Interact.js)",
        "Custom event overlap layout algorithm",
        "Recurring events & checklist progress",
        "Desktop reminder notifications",
        "Light/dark theme persistence (localStorage)",
      ],
      links: [
        {
          label: "Firestore",
          href: "https://firebase.google.com/docs/firestore",
        },
        {
          label: "Interact.js",
          href: "https://interactjs.io/",
        },
      ],
      images: [],
    },
  },

  {
    title: "CampusClub House",
    year: 2023,
    status: "Ongoing",
    description:
      "A social platform helping students discover and organize in‑person and virtual activities, gatherings, and events across shared interests, hobbies, and professions. Note: this build includes the frontend; sign‑up/auth flows were not completed.",
    tech: ["React", "Tailwind", "Firebase"],
    image:
      "https://images.unsplash.com/photo-1523580846011-d3a5bc25702b?q=80&w=1200&auto=format&fit=crop", // campus/events placeholder
    demoLink: "https://campusclubhouse.web.app/",
    repoLink: "https://github.com/arhs02/CampusClubHouse",
  },

  {
    title: "Codelab",
    year: 2024,
    status: "Ongoing",
    description:
      "Codelab is an online code editor to write, edit, and execute code directly in the browser. It offers multi‑language support (e.g., JavaScript, Python), real‑time execution, syntax highlighting, responsive design, and shareable links for quick collaboration.",
    tech: ["React", "Tailwind", "Syntax Highlighting"],
    image:
      "https://images.unsplash.com/photo-1517433456452-f9633a875f6f?q=80&w=1200&auto=format&fit=crop", // code editor themed
    // demoLink: none
    repoLink: "https://github.com/arhs02/codelab",
  },

  // Research
  {
    title: "GRASP",
    year: 2025,
    status: "Completed",
    description:
      "Cross‑modal self‑supervised molecular representation learning that aligns graph structures and SMILES using contrastive pre‑training; transfers well to MoleculeNet tasks with less labeled data.",
    tech: [
      "PyTorch",
      "PyTorch Geometric",
      "Transformers",
      "RDKit",
      "GNN",
      "ChemBERTa",
      "Self‑Supervised",
    ],
    image:
      "https://t4.ftcdn.net/jpg/07/28/41/19/360_F_728411989_LBR8P377a0nU8V6rZpVmVqzvrU128OhU.jpg", // local reliable thumbnail
    repoLink: "https://github.com/RitwijParmar/grasp-deep-learning-project",
    caseStudy: {
      problem:
        "Computational chemistry suffers from scarce labeled molecular data; labeling is expensive and slow. Goal: learn unified molecular embeddings by aligning graph and SMILES modalities for efficient transfer to downstream tasks.",
      constraints: [
        "Extremely limited labeled data",
        "Scale to >100M unlabeled molecules (PubChem)",
        "Train efficiently on commodity GPUs (Kaggle P100)",
      ],
      approach:
        "Data: Pulled ~352 compressed SDF archives from PubChem (≈113 GB), extracted ~176M canonical SMILES using RDKit in a streaming, memory‑safe pass.\n\nPipeline: Initially on‑the‑fly featurization in PyTorch DataLoader (RDKit graphs + SMILES tokenization) caused CPU bottlenecks; mitigated via parallel workers and batching. Explored TFRecord precompute for >7 it/s on M1 GPU, but stayed with optimized PyTorch path for simplicity.\n\nModel: Dual‑encoder with a GIN graph encoder (PyTorch Geometric) and a ChemBERTa SMILES encoder (Hugging Face). Projection heads map to a shared embedding space. InfoNCE contrastive loss aligns modalities (same molecule close; different far).\n\nTraining: Pre‑trained on 500k PubChem samples for 5 epochs on a Kaggle P100, ~7.2–7.3 it/s; robust checkpointing for best/final models.",
      results: [
        "InfoNCE convergence: avg loss ↓ from 0.0786 → 0.0039 (E1→E5)",
        "Strong cross‑modal alignment (cosine diag high; off‑diag low/neg)",
        "BBBP ROC‑AUC 0.94",
        "Tox21 ROC‑AUC 0.8186",
        "ESOL RMSE 0.8986",
      ],
      highlights: [
        "Cross‑modal contrastive learning (graphs + SMILES)",
        "Dual encoders: GIN (graphs) + ChemBERTa (SMILES)",
        "Optimized PyTorch data pipeline with RDKit streaming",
        "Transfers with less labeled data than supervised baselines",
      ],
      links: [
        {
          label: "PubChem (Compounds)",
          href: "https://pubchem.ncbi.nlm.nih.gov/docs/compounds",
        },
        { label: "MoleculeNet benchmark", href: "https://moleculenet.org/" },
        {
          label: "SimCLR (contrastive)",
          href: "https://arxiv.org/abs/2002.05709",
        },
        {
          label: "CLIP (cross‑modal)",
          href: "https://arxiv.org/abs/2103.00020",
        },
        { label: "ChemBERTa", href: "https://arxiv.org/abs/2010.09885" },
      ],
    },
  },

  // Completed
  {
    title: "HealthAI Connect",
    year: 2025,
    status: "Completed",
    team: "Three-person final-year BE project, Muffakham Jah College of Engineering & Technology (Osmania University)",
    description:
      "A diagnostic platform carrying four separate models: Random Forest over structured symptoms, a TF-IDF classifier over free-text descriptions, and two transfer-learned CNNs reading chest X-rays and brain MRIs — with a FAISS-backed RAG chatbot grounding medication guidance in retrieved text. Published in Taylor & Francis AI Frontiers.",
    tech: [
      "Python",
      "Flask",
      "TensorFlow",
      "VGG-16",
      "scikit-learn",
      "LangChain",
      "FAISS",
      "Gemini",
      "SQLite",
    ],
    image: "/projects/health-01-card.webp",
    repoLink: "https://github.com/arhs02/HealthAI-Connect",
    metrics: { perf: 92, a11y: 96, bundle: "—" },
    caseStudy: {
      problem:
        "Diagnostic tooling splits into expensive specialist systems and generic symptom checkers that guess. The aim was one platform that could take whatever a patient actually arrives with — a list of symptoms, a paragraph describing how they feel, or a scan — and route each to a model suited to that shape of input, without the medication advice drifting into invention.",
      constraints: [
        "Four input types, each needing a different model rather than one stretched to fit",
        "Limited labelled medical imaging data, so training from scratch was not viable",
        "Medication guidance had to be grounded in retrieved text, not generated freely",
        "Inference on CPU, served from Flask",
        "Output had to be framed as triage, never as a diagnosis",
      ],
      approach:
        "Structured symptoms: a Random Forest over a symptom matrix, benchmarked against a Decision Tree with K-fold cross-validation.\n\nFree-text descriptions: a Passive Aggressive Classifier on TF-IDF features, chosen after comparing it with Naive Bayes across both TF-IDF and Count Vectorizer representations.\n\nImaging: two transfer-learned CNNs rather than one — VGG-16 for chest X-ray pneumonia classification, and a Sequential transfer-learning model for brain MRI tumour detection. ImageNet weights made both trainable on the small datasets available.\n\nMedication guidance: a LangChain RAG pipeline over a FAISS index built with sentence-transformers embeddings, with Gemini generating only from retrieved passages so recommendations stay anchored to source text.\n\nAround these sit the ordinary product parts — appointment booking, patient and clinician dashboards, a nutrition analyser — and a disclaimer on every prediction screen stating the output is not a substitute for professional diagnosis.",
      results: [
        "Symptom classifier: Random Forest reached 98.58% accuracy and a 98.55% F1-score, beating a Decision Tree baseline that averaged 93.49% on the test set",
        "Free-text classifier: Passive Aggressive with TF-IDF reached 93.9%, against 89% for the best Naive Bayes configuration",
        "Brain tumour CNN: 99.42% training accuracy at 0.0158 loss, holding 98.33% on validation",
        "Pneumonia CNN: 97.95% training accuracy, 90.87% on validation — the widest train/validation gap in the system and the model most in need of more data",
        "RAG grounding keeps medication guidance tied to retrieved passages rather than free generation",
        "Published in Taylor & Francis AI Frontiers, October 2025",
      ],
      highlights: [
        "Four models matched to four input types, not one model stretched across them",
        "Every model choice justified against a benchmarked alternative",
        "Transfer learning used to work around scarce labelled medical imaging",
        "LangChain + FAISS retrieval grounding the medication chatbot",
        "Flask application with SQLite persistence and role-separated dashboards",
        "Medical disclaimer surfaced on every prediction screen",
      ],
      links: [
        {
          label: "GitHub",
          href: "https://github.com/arhs02/HealthAI-Connect",
        },
        {
          label: "Project report (PDF)",
          href: "https://github.com/arhs02/HealthAI-Connect/blob/main/PPts%20nd%20report/report/HealthAI_connect.pdf",
        },
        {
          label: "Project presentation (PDF)",
          href: "https://github.com/arhs02/HealthAI-Connect/blob/main/PPts%20nd%20report/ppt/BATCH_17_REVIEW_2.pdf",
        },
      ],
      images: [
        {
          src: "/projects/health-02-tumor.webp",
          alt: "Brain tumour detection: an uploaded axial MRI with the result reading tumour detected, beside a clinical reference panel.",
        },
        {
          src: "/projects/health-03-pneumonia.webp",
          alt: "Pneumonia detection: an uploaded chest X-ray awaiting prediction, with a disclaimer banner across the top stating this is not a substitute for professional diagnosis.",
        },
        {
          src: "/projects/health-05-symptoms.webp",
          alt: "Symptom-based disease predictor, taking up to six symptoms as structured input for the Random Forest classifier.",
        },
        {
          src: "/projects/health-07-chatbot.webp",
          alt: "The RAG-backed consultancy chatbot answering a patient question in a conversational thread.",
        },
        {
          src: "/projects/health-04-dashboard.webp",
          alt: "Patient dashboard with upcoming appointments, a BMI calculator and the nutrition analyser.",
        },
        {
          src: "/projects/health-06-nutrivision.webp",
          alt: "NutriVision analysing a photographed meal and returning a nutritional breakdown against the patient's profile.",
        },
      ],
    },
  },
  {
    title: "Intellibot",
    year: 2023,
    status: "Completed",
    description:
      "Chat and image generation system integrating GPT and DALL·E with voice I/O.",
    tech: ["Node.js", "Express", "React"],
    image:
      "https://images.unsplash.com/photo-1518779578993-ec3579fee39f?q=80&w=1200&auto=format&fit=crop",
    demoLink: "https://intellibot-one.vercel.app/",
    repoLink: "https://github.com/arhs02/intellibot",
    metrics: { perf: 93, a11y: 98, bundle: "240KB" },
  },
  {
    title: "WeatherWiz",
    year: 2023,
    status: "Completed",
    description:
      "WeatherWiz is a React app for checking current weather and weekly forecasts for any city using the OpenWeatherMap API. Built while learning React.",
    tech: ["React", "OpenWeatherMap"],
    image:
      "https://images.pexels.com/photos/1118873/pexels-photo-1118873.jpeg?cs=srgb&dl=pexels-jplenio-1118873.jpg&fm=jpg", // local reliable thumbnail
    // demoLink: none
    repoLink: "https://github.com/arhs02/weatherwiz",
  },
  {
    title: "SonicWave",
    year: 2023,
    status: "Completed",
    description:
      "SonicWave is a custom music player I built to practice JavaScript and UI design—simple controls, clean UI, and basic playlist handling.",
    tech: ["JavaScript", "HTML", "CSS"],
    image:
      "https://images.unsplash.com/photo-1511379938547-c1f69419868d?q=80&w=1200&auto=format&fit=crop", // music-themed placeholder
    demoLink: "https://arhs02.github.io/SonicWave/",
    repoLink: "https://github.com/arhs02/SonicWave",
  },
  {
    title: "Dynamic Calendar Wallpaper (iOS)",
    year: 2022,
    status: "Completed",
    description:
      "An advanced iOS Shortcut that renders a daily lock-screen calendar via HTML/CSS and Base64 images.",
    tech: ["iOS Shortcuts", "HTML", "CSS"],
    image:
      "https://images.unsplash.com/photo-1505238680356-667803448bb6?q=80&w=1200&auto=format&fit=crop",
    repoLink: "https://github.com/arhs02/IOS-Dyna-Schedule-Wallpaper",
    metrics: { perf: 99, a11y: 100, bundle: "0KB" },
  },
];

export default projects;
