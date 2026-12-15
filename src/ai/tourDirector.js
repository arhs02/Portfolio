import { getCheckpointById } from "./checkpoints.js";

/**
 * Tracks live viewport visibility across `[data-checkpoint]` DOM elements
 * using IntersectionObserver + dwell timing + scroll velocity guard.
 * Notifies listeners when the visitor lingers >= dwellMs on an unseen checkpoint.
 */
export class ViewportCheckpointObserver {
  constructor({
    dwellMs = 1500,
    onActiveChange,
    onDwellCheckpoint,
  } = {}) {
    this.dwellMs = dwellMs;
    this.onActiveChange = onActiveChange;
    this.onDwellCheckpoint = onDwellCheckpoint;

    this.enabled = false;
    this.activeId = "hero";
    this.visibleIds = new Set(["hero"]);
    this.ratios = new Map();
    this.visitedIds = new Set(["hero"]);
    this.journeyHistory = [
      { id: "hero", title: "Overview", at: Date.now() },
    ];
    this.dwellTimer = null;
    this.lastScrollAt = 0;
    this.observer = null;
    this.mutationObserver = null;
    this.rootEl = null;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled && this.dwellTimer) {
      clearTimeout(this.dwellTimer);
      this.dwellTimer = null;
    }
  }

  markVisited(id) {
    if (id) this.visitedIds.add(id);
  }

  recordJourney(id) {
    const cp = getCheckpointById(id);
    if (!cp) return;
    const last = this.journeyHistory[this.journeyHistory.length - 1];
    if (last?.id === id) return;
    this.journeyHistory = [
      ...this.journeyHistory.slice(-7),
      { id: cp.id, title: cp.title, at: Date.now() },
    ];
  }

  setExplicitActive(id) {
    if (!id) return;
    this.activeId = id;
    this.recordJourney(id);
    this.onActiveChange?.(this.getSnapshot());
  }

  getSnapshot() {
    const active = getCheckpointById(this.activeId);
    const visible = Array.from(this.visibleIds)
      .map((id) => getCheckpointById(id))
      .filter(Boolean)
      .map((cp) => ({ id: cp.id, title: cp.title, kind: cp.kind }));

    return {
      activeCheckpoint: active
        ? {
            id: active.id,
            title: active.title,
            kind: active.kind,
            view: active.view,
            entityId: active.entityId,
            summary: active.summary,
          }
        : null,
      visibleCheckpoints: visible.slice(0, 6),
      journeyHistory: this.journeyHistory.map((j) => j.title),
    };
  }

  _pickBestCheckpoint() {
    let bestId = null;
    let bestScore = -1;
    const vh = window.innerHeight || 800;

    for (const [id, entry] of this.ratios.entries()) {
      if (!entry.isIntersecting || entry.ratio <= 0.12) continue;
      const rect = entry.target.getBoundingClientRect();
      const centerDist = Math.abs((rect.top + rect.bottom) / 2 - vh * 0.45);
      const centerScore = Math.max(0, 1 - centerDist / vh);
      // Prefer card-level checkpoints over outer section wrappers when visible
      const cp = getCheckpointById(id);
      const specificityBoost = cp?.kind === "section" ? 0 : 0.35;
      const score = entry.ratio + centerScore * 0.5 + specificityBoost;
      if (score > bestScore) {
        bestScore = score;
        bestId = id;
      }
    }
    return bestId;
  }

  _scheduleDwellCheck(candidateId) {
    if (this.dwellTimer) {
      clearTimeout(this.dwellTimer);
      this.dwellTimer = null;
    }
    if (!this.enabled || !candidateId || this.visitedIds.has(candidateId)) {
      return;
    }

    this.dwellTimer = setTimeout(() => {
      this.dwellTimer = null;
      if (!this.enabled) return;
      const sinceScroll = Date.now() - this.lastScrollAt;
      if (sinceScroll < 650) {
        // User is still actively scrolling; wait briefly and re-check
        this._scheduleDwellCheck(this.activeId);
        return;
      }
      if (this.activeId === candidateId && !this.visitedIds.has(candidateId)) {
        const cp = getCheckpointById(candidateId);
        if (cp) {
          this.visitedIds.add(candidateId);
          this.onDwellCheckpoint?.(cp, this.getSnapshot());
        }
      }
    }, this.dwellMs);
  }

  refreshTargets() {
    if (!this.observer || !this.rootEl) return;
    this.observer.disconnect();
    this.ratios.clear();
    this.visibleIds.clear();

    const els = this.rootEl.querySelectorAll("[data-checkpoint]");
    els.forEach((el) => this.observer.observe(el));
  }

  observe(rootEl) {
    this.disconnect();
    if (!rootEl || typeof IntersectionObserver === "undefined") return;
    this.rootEl = rootEl;

    this._onScroll = () => {
      this.lastScrollAt = Date.now();
    };
    window.addEventListener("scroll", this._onScroll, { passive: true });

    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.getAttribute("data-checkpoint");
          if (!id) continue;
          if (entry.isIntersecting) {
            this.ratios.set(id, {
              isIntersecting: true,
              ratio: entry.intersectionRatio,
              target: entry.target,
            });
            this.visibleIds.add(id);
          } else {
            this.ratios.delete(id);
            this.visibleIds.delete(id);
          }
        }

        const best = this._pickBestCheckpoint();
        if (best && best !== this.activeId) {
          this.activeId = best;
          this.recordJourney(best);
          this.onActiveChange?.(this.getSnapshot());
          this._scheduleDwellCheck(best);
        } else if (best && this.enabled && !this.visitedIds.has(best) && !this.dwellTimer) {
          this._scheduleDwellCheck(best);
        }
      },
      {
        threshold: [0.15, 0.35, 0.6, 0.85],
        rootMargin: "-10% 0px -15% 0px",
      },
    );

    this.refreshTargets();

    this.mutationObserver = new MutationObserver(() => {
      this.refreshTargets();
    });
    this.mutationObserver.observe(rootEl, { childList: true, subtree: true });
  }

  disconnect() {
    if (this.dwellTimer) {
      clearTimeout(this.dwellTimer);
      this.dwellTimer = null;
    }
    if (this._onScroll) {
      window.removeEventListener("scroll", this._onScroll);
      this._onScroll = null;
    }
    this.observer?.disconnect();
    this.observer = null;
    this.mutationObserver?.disconnect();
    this.mutationObserver = null;
    this.ratios.clear();
    this.visibleIds.clear();
    this.rootEl = null;
  }
}
