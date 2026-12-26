import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, vi, afterEach } from "vitest";
import CaseStudy from "../src/components/CaseStudy.jsx";
import CommandPalette from "../src/components/alterego/CommandPalette.jsx";
import AlterEgoApp from "../src/components/alterego/AlterEgoApp.jsx";
import projects from "../src/data/projects.js";

globalThis.React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const activeRoots = [];

function mountElement(element) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(element);
  });
  activeRoots.push({ root, container });
  return { container, root };
}

function stubMatchMedia() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

function typeIntoInput(input, value) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  ).set;
  act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

afterEach(() => {
  while (activeRoots.length > 0) {
    const { root, container } = activeRoots.pop();
    act(() => {
      root.unmount();
    });
    container.remove();
  }
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const dualWieldProj = projects.find((p) => p.title === "DualWield");
const immersEstateProj = projects.find((p) => p.title === "ImmersEstate");

describe("CaseStudy theme support", () => {
  it("renders light warm-paper theme by default for ClassicApp compatibility", () => {
    const onClose = vi.fn();
    const { container } = mountElement(
      <CaseStudy project={dualWieldProj} onClose={onClose} />,
    );

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog.getAttribute("data-theme")).toBe("light");
    expect(dialog.className).toContain("bg-[var(--paper)]");
    expect(dialog.className).not.toContain("bg-[#0a1018]/92");
  });

  it("renders dark smoked obsidian glass classes with theme='dark' and closes on Escape", () => {
    const onClose = vi.fn();
    const { container } = mountElement(
      <CaseStudy project={immersEstateProj} onClose={onClose} theme="dark" />,
    );

    const backdrop = container.firstElementChild;
    expect(backdrop).not.toBeNull();
    expect(backdrop.className).toContain("bg-slate-950/75");

    const dialog = container.querySelector('[data-theme="dark"]');
    expect(dialog).not.toBeNull();
    expect(dialog.className).toContain("bg-[#0a1018]/92");
    expect(dialog.className).toContain("border-white/15");
    expect(dialog.className).toContain("text-stone-100");

    const titleEl = dialog.querySelector("h3");
    expect(titleEl?.textContent).toBe("ImmersEstate");
    expect(titleEl?.className).toContain("text-stone-50");

    const sectionHeading = dialog.querySelector("h4");
    expect(sectionHeading?.className).toContain("text-[#e2b878]");

    const proseParagraph = dialog.querySelector("section p");
    expect(proseParagraph?.className).toContain("text-stone-300");

    const techChip = [...dialog.querySelectorAll("span")].find(
      (el) => el.textContent === "Three.js",
    );
    expect(techChip).toBeDefined();
    expect(techChip.className).toContain("font-mono");
    expect(techChip.className).toContain("bg-white/8");
    expect(techChip.className).toContain("text-stone-200");
    expect(techChip.className).toContain("border-white/15");

    const liveLink = [...dialog.querySelectorAll("a")].find((a) =>
      a.textContent?.includes("Live"),
    );
    expect(liveLink?.className).toContain("ae-btn-primary");

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not close CaseStudy on Escape when CommandPalette sits above it, and stops immediate propagation when closing as top modal", () => {
    const onCaseClose = vi.fn();
    const onCmdClose = vi.fn();
    const { root } = mountElement(
      <>
        <CaseStudy
          project={dualWieldProj}
          onClose={onCaseClose}
          theme="dark"
        />
        <CommandPalette
          open={true}
          items={[{ id: "view-work", group: "Views", label: "Work" }]}
          onSelect={vi.fn()}
          onClose={onCmdClose}
        />
      </>,
    );

    // CommandPalette (.ae-cmd-dialog, z-55) is above CaseStudy (z-50): Esc closes CommandPalette only
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    expect(onCmdClose).toHaveBeenCalledTimes(1);
    expect(onCaseClose).not.toHaveBeenCalled();

    // Re-render with CommandPalette closed so CaseStudy is top modal
    act(() => {
      root.render(
        <>
          <CaseStudy
            project={dualWieldProj}
            onClose={onCaseClose}
            theme="dark"
          />
          <CommandPalette
            open={false}
            items={[{ id: "view-work", group: "Views", label: "Work" }]}
            onSelect={vi.fn()}
            onClose={onCmdClose}
          />
        </>,
      );
    });

    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    expect(onCaseClose).toHaveBeenCalledTimes(1);

    // Verify CaseStudy stops immediate propagation so sibling Escape listeners do not fire simultaneously
    const lateSibling = vi.fn();
    const { container } = mountElement(
      <CaseStudy project={dualWieldProj} onClose={vi.fn()} theme="dark" />,
    );
    document.addEventListener("keydown", lateSibling);
    try {
      expect(container.querySelector('[data-theme="dark"]')).not.toBeNull();
      act(() => {
        document.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
      });
      expect(lateSibling).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener("keydown", lateSibling);
    }
  });
});

describe("CommandPalette", () => {
  const SAMPLE_ITEMS = [
    {
      id: "view-work",
      group: "Views",
      label: "Work",
      subtitle: "Browse all engineering projects",
    },
    {
      id: "proj-dualwield",
      group: "Projects",
      label: "DualWield",
      subtitle: "2026 · Blind multi-model review CLI",
      keywords: ["Python", "Claude", "Gemini"],
    },
    {
      id: "proj-pantry",
      group: "Projects",
      label: "Pantry",
      subtitle: "2026 · Expo + Supabase mobile tracker",
      keywords: ["React Native", "Expo"],
    },
    {
      id: "action-brain",
      group: "Actions",
      label: "Inspect AI Brain",
      subtitle: "Open RAG retrieval & tool-call telemetry",
    },
  ];

  it("renders nothing when open is false", () => {
    const { container } = mountElement(
      <CommandPalette
        open={false}
        items={SAMPLE_ITEMS}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("filters items when typing, navigates with arrows, selects on Enter, and closes on Escape", () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const { container } = mountElement(
      <CommandPalette
        open={true}
        items={SAMPLE_ITEMS}
        onSelect={onSelect}
        onClose={onClose}
      />,
    );

    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("⌘K");

    const input = container.querySelector('input[aria-label="Search commands"]');
    expect(input).not.toBeNull();

    // ArrowDown highlights second item (DualWield), ArrowUp wraps/returns cleanly
    act(() => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
      );
    });
    let options = [...container.querySelectorAll('[role="option"]')];
    expect(options[1].getAttribute("aria-selected")).toBe("true");

    act(() => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }),
      );
    });
    options = [...container.querySelectorAll('[role="option"]')];
    expect(options[0].getAttribute("aria-selected")).toBe("true");

    // Type "DualWield" to filter down to matching item
    typeIntoInput(input, "DualWield");
    options = [...container.querySelectorAll('[role="option"]')];
    expect(options.length).toBe(1);
    expect(options[0].textContent).toContain("DualWield");

    // Press Enter to select highlighted filtered item
    act(() => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0].id).toBe("proj-dualwield");

    // Type "zzzzzz" to verify empty results state cleanly
    typeIntoInput(input, "zzzzzz");
    expect(container.querySelectorAll('[role="option"]').length).toBe(0);
    expect(container.textContent).toContain("No matching commands");

    // Backdrop click invokes onClose
    act(() => {
      container.querySelector(".ae-cmd-backdrop").click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Press Escape to close
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe("AlterEgoApp CommandPalette, Cmd/Ctrl+K shortcuts, and unified Escape stack", () => {
  it("toggles CommandPalette via Topbar button and Cmd+K / Ctrl+K, ignoring isComposing and Shift+Cmd+K", async () => {
    stubMatchMedia();
    const { container } = mountElement(
      <AlterEgoApp onSwitchToClassic={vi.fn()} />,
    );

    const triggerBtn = container.querySelector(
      'button[aria-label="Open command palette"]',
    );
    expect(triggerBtn).not.toBeNull();
    expect(triggerBtn.textContent).toContain("⌘K");

    // Ignored when IME composition or Shift modifier is active
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "k",
          metaKey: true,
          isComposing: true,
          bubbles: true,
        }),
      );
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "k",
          metaKey: true,
          shiftKey: true,
          bubbles: true,
        }),
      );
    });
    expect(container.querySelector(".ae-cmd-dialog")).toBeNull();

    // Opens on Cmd+K
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "k",
          metaKey: true,
          bubbles: true,
        }),
      );
    });
    expect(container.querySelector(".ae-cmd-dialog")).not.toBeNull();

    // Closes on Ctrl+K toggle
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "k",
          ctrlKey: true,
          bubbles: true,
        }),
      );
    });
    expect(container.querySelector(".ae-cmd-dialog")).toBeNull();

    // Opens via Topbar search button
    act(() => {
      triggerBtn.click();
    });
    expect(container.querySelector(".ae-cmd-dialog")).not.toBeNull();

    // Close CommandPalette, open Brain drawer, then open ExperienceDetailModal:
    // verify Cmd+K is ignored AND Escape does NOT dismiss Brain drawer or Settings behind ExperienceDetailModal
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    const brainBtn = container.querySelector('button[aria-label="Inspect AI brain"]');
    act(() => {
      brainBtn.click();
    });
    expect(container.querySelector(".ae-brain-drawer")).not.toBeNull();

    const expNavBtn = [...container.querySelectorAll(".ae-nav-btn")].find(
      (btn) => btn.textContent?.trim() === "Experience",
    );
    act(() => {
      expNavBtn.click();
    });
    const readMoreBtn = [...container.querySelectorAll("button")].find(
      (btn) => btn.textContent?.trim() === "Read more",
    );
    expect(readMoreBtn).toBeDefined();
    act(() => {
      readMoreBtn.click();
    });
    expect(
      container.querySelector('[role="dialog"][aria-modal="true"]'),
    ).not.toBeNull();

    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
      );
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    expect(container.querySelector(".ae-cmd-dialog")).toBeNull();
    expect(container.querySelector(".ae-brain-drawer")).not.toBeNull();

    // Also verify Settings popover stays open on Escape when ExperienceDetailModal is active
    const settingsBtn = container.querySelector('button[aria-label="Model settings"]');
    act(() => {
      settingsBtn.click();
    });
    expect(container.querySelector(".ae-settings-popover")).not.toBeNull();
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    expect(container.querySelector(".ae-settings-popover")).not.toBeNull();

    // Flush any lazy Suspense microtasks cleanly inside act
    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });
  });

  it("executes projects (dark CaseStudy), experience, views, light modes, tour, and brain from CommandPalette", async () => {
    stubMatchMedia();
    const { container } = mountElement(
      <AlterEgoApp onSwitchToClassic={vi.fn()} />,
    );

    const openAndSelect = (queryText, expectedLabel) => {
      act(() => {
        document.dispatchEvent(
          new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
        );
      });
      const input = container.querySelector('input[aria-label="Search commands"]');
      expect(input).not.toBeNull();
      typeIntoInput(input, queryText);
      const option = [...container.querySelectorAll('[role="option"]')].find((el) =>
        el.textContent?.includes(expectedLabel),
      );
      expect(option).toBeDefined();
      act(() => {
        option.click();
      });
    };

    // 1. Light mode ("Dawn")
    openAndSelect("Dawn", "Dawn");
    const seasonPill = container.querySelector(".ae-season-pill");
    expect(seasonPill?.textContent?.trim()).toBe("Dawn");

    // 2. View ("Skills") and View ("Resume")
    openAndSelect("Skills", "Skills");
    expect(container.querySelector('[data-checkpoint="section-skills"]')).not.toBeNull();

    openAndSelect("Resume", "Resume");
    expect(container.querySelector('[data-checkpoint="section-resume"]')).not.toBeNull();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 80));
    });

    // 3. Experience ("Blovo Animal Health")
    openAndSelect("Blovo", "Blovo Animal Health");
    expect(container.querySelector('[data-checkpoint="exp-blovo"]')).not.toBeNull();

    // 4. Action: Inspect AI Brain
    openAndSelect("Inspect AI Brain", "Inspect AI Brain");
    expect(container.querySelector(".ae-brain-drawer")).not.toBeNull();

    // 5. Action: Start 60s Guided Tour
    openAndSelect("Start 60s Guided Tour", "Start 60s Guided Tour");
    expect(container.querySelector(".ae-tour-controls")).not.toBeNull();

    // 6. Project: DualWield -> opens dark smoked-glass CaseStudy
    openAndSelect("DualWield", "DualWield");
    await act(async () => {
      await new Promise((r) => setTimeout(r, 80));
    });
    const darkCaseStudy = container.querySelector('[data-theme="dark"]');
    expect(darkCaseStudy).not.toBeNull();
    expect(darkCaseStudy.textContent).toContain("DualWield");

    // 7. Cmd+K safely overrides open CaseStudy without leaving stacked modals
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
      );
    });
    expect(container.querySelector('[data-theme="dark"]')).toBeNull();
    expect(container.querySelector(".ae-cmd-dialog")).not.toBeNull();

    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });
  });

  it("enforces Escape stack precedence (openCaseStudy -> commandOpen -> brainOpen -> settingsOpen)", async () => {
    stubMatchMedia();
    const { container } = mountElement(
      <AlterEgoApp onSwitchToClassic={vi.fn()} />,
    );

    // 1. Open Settings popover first, then open Brain drawer + CommandPalette
    const settingsBtn = container.querySelector('button[aria-label="Model settings"]');
    act(() => {
      settingsBtn.click();
    });
    expect(container.querySelector(".ae-settings-popover")).not.toBeNull();

    // Open CommandPalette with Cmd+K while settings is open
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
      );
    });
    expect(container.querySelector(".ae-cmd-dialog")).not.toBeNull();
    expect(container.querySelector(".ae-settings-popover")).not.toBeNull();

    // First Escape closes CommandPalette ONLY, leaving Settings popover open
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(container.querySelector(".ae-cmd-dialog")).toBeNull();
    expect(container.querySelector(".ae-settings-popover")).not.toBeNull();

    // Next Escape closes Settings popover
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(container.querySelector(".ae-settings-popover")).toBeNull();

    // 2. Open Brain drawer, then open CommandPalette on top
    const brainBtn = container.querySelector('button[aria-label="Inspect AI brain"]');
    act(() => {
      brainBtn.click();
    });
    expect(container.querySelector(".ae-brain-drawer")).not.toBeNull();

    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
      );
    });
    expect(container.querySelector(".ae-cmd-dialog")).not.toBeNull();

    // Escape closes CommandPalette ONLY, keeping Brain drawer open
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(container.querySelector(".ae-cmd-dialog")).toBeNull();
    expect(container.querySelector(".ae-brain-drawer")).not.toBeNull();

    // 3. Open DualWield CaseStudy while Brain drawer is STILL open
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "k", metaKey: true, bubbles: true }),
      );
    });
    const input = container.querySelector('input[aria-label="Search commands"]');
    typeIntoInput(input, "DualWield");
    const dualWieldOpt = [...container.querySelectorAll('[role="option"]')].find((el) =>
      el.textContent?.includes("DualWield"),
    );
    act(() => {
      dualWieldOpt.click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 80));
    });

    expect(container.querySelector('[data-theme="dark"]')).not.toBeNull();
    expect(container.querySelector(".ae-brain-drawer")).not.toBeNull();
    expect(container.querySelector(".ae-cmd-dialog")).toBeNull();

    // Escape closes CaseStudy ONLY and keeps BrainInspectorDrawer open
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(container.querySelector('[data-theme="dark"]')).toBeNull();
    expect(container.querySelector(".ae-brain-drawer")).not.toBeNull();

    // Next Escape closes BrainInspectorDrawer
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(container.querySelector(".ae-brain-drawer")).toBeNull();
  });
});
