import { describe, it, expect } from "vitest";
import { searchKnowledge } from "../src/ai/knowledgeIndex.js";
import { askAlterEgo } from "../src/ai/alterEgoAgent.js";
import { CHECKPOINTS, GUIDED_TOUR_STOPS, getCheckpointById } from "../src/ai/checkpoints.js";
import projects from "../src/data/projects.js";
import experience from "../src/data/experience.js";

const FORBIDDEN_CONFIDENTIAL_PATTERN =
  /\blovo\b|lovotails|0f086010|sky song|railway/i;

function collectStrings(value, acc = []) {
  if (typeof value === "string") {
    acc.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, acc);
  } else if (value && typeof value === "object") {
    for (const val of Object.values(value)) collectStrings(val, acc);
  }
  return acc;
}

describe("Knowledge retrieval & BM25 ranking", () => {
  it("ranks DualWield #1 for 'DualWield'", () => {
    const hits = searchKnowledge("DualWield", 5);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].doc.id).toBe("proj-dualwield");
  });

  it("ranks L-GRIP #1 for 'L-GRIP 70B Kafka Neo4j'", () => {
    const hits = searchKnowledge("L-GRIP 70B Kafka Neo4j", 5);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].doc.id).toBe("proj-l-grip");
  });
});

describe("Alter-Ego intent routing & deictic viewport resolution", () => {
  it("routes 'Blovo Animal Health' to Blovo spotlight without confidential leaks", async () => {
    const result = await askAlterEgo("Blovo Animal Health");

    expect(result.uiAction?.view).toBe("spotlight");
    expect(result.uiAction?.companyId).toBe("blovo");
    expect(result.toolCall?.label).toBe("Blovo Animal Health");
    expect(typeof result.reply).toBe("string");
    expect(result.reply.length).toBeGreaterThan(0);
    expect(Array.isArray(result.suggestions)).toBe(true);
    expect(typeof result.engine).toBe("string");
    expect(result.reply).not.toMatch(FORBIDDEN_CONFIDENTIAL_PATTERN);
  });

  it("routes 'Tell me about yourself' to 'About Rahman' rather than Blovo Animal Health", async () => {
    const result = await askAlterEgo("Tell me about yourself");
    expect(result.toolCall?.name).toBe("show_about");
    expect(result.toolCall?.label).toBe("About Rahman");
    expect(result.uiAction?.view).toBe("hero");
    expect(result.reply).not.toMatch(FORBIDDEN_CONFIDENTIAL_PATTERN);
  });

  it("keeps GUIDED_TOUR_STOPS valid and starts immediately on Blovo Animal Health without repeating the greeting", () => {
    expect(GUIDED_TOUR_STOPS.length).toBeGreaterThanOrEqual(4);
    expect(GUIDED_TOUR_STOPS[0].checkpointId).toBe("exp-blovo");
    for (const stop of GUIDED_TOUR_STOPS) {
      const cp = getCheckpointById(stop.checkpointId);
      expect(cp, `Missing checkpoint ${stop.checkpointId}`).not.toBeNull();
      expect(cp.narration).not.toMatch(FORBIDDEN_CONFIDENTIAL_PATTERN);
    }
  });

  it("resolves deictic 'how did you build this?' against active Pantry checkpoint", async () => {
    const pantryCheckpoint = getCheckpointById("proj-pantry");
    expect(pantryCheckpoint).not.toBeNull();
    expect(pantryCheckpoint?.entityId).toBe("Pantry");

    const result = await askAlterEgo("how did you build this?", {
      viewportContext: {
        activeCheckpoint: {
          id: "proj-pantry",
          kind: "project",
          entityId: "Pantry",
        },
      },
    });

    expect(result.toolCall?.label).toBe("Pantry");
    expect(result.toolCall?.args?.titles).toContain("Pantry");
    expect(result.uiAction?.highlightCheckpointId).toBe("proj-pantry");
    expect(result.reply).toContain("Pantry");
    expect(result.reply).not.toMatch(FORBIDDEN_CONFIDENTIAL_PATTERN);
  });
});

describe("Private repository & Blovo confidentiality guardrails", () => {
  it("enforces repoLink '#' on private projects and verified ImmersEstate demoLink", () => {
    const privateTitles = ["DualWield", "Pantry", "L-GRIP", "ImmersEstate"];
    for (const title of privateTitles) {
      const proj = projects.find((p) => p.title === title);
      expect(proj, `Expected project ${title} to exist`).toBeDefined();
      expect(proj.repoLink).toBe("#");
    }

    const immersEstate = projects.find((p) => p.title === "ImmersEstate");
    expect(immersEstate.demoLink).toBe("https://immersestate-cun7.vercel.app");
  });

  it("contains zero forbidden confidential strings across experience, projects, and checkpoint narrations", () => {
    const expViolations = collectStrings(experience).filter((s) =>
      FORBIDDEN_CONFIDENTIAL_PATTERN.test(s),
    );
    expect(expViolations).toEqual([]);

    const projectViolations = collectStrings(projects).filter((s) =>
      FORBIDDEN_CONFIDENTIAL_PATTERN.test(s),
    );
    expect(projectViolations).toEqual([]);

    const checkpointNarrations = [...CHECKPOINTS.keys()].flatMap((id) => {
      const cp = getCheckpointById(id);
      return [cp?.title || "", cp?.narration || "", cp?.summary || ""];
    });
    const checkpointViolations = checkpointNarrations.filter((s) =>
      FORBIDDEN_CONFIDENTIAL_PATTERN.test(s),
    );
    expect(checkpointViolations).toEqual([]);
  });
});
