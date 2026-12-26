import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { FiCornerDownLeft, FiSearch, FiX } from "react-icons/fi";

function matchesQuery(item, tokens) {
  if (!tokens.length) return true;
  const hay = [
    item?.label,
    item?.subtitle,
    item?.group,
    ...(Array.isArray(item?.keywords) ? item.keywords : []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return tokens.every((token) => hay.includes(token));
}

/**
 * Keyboard-navigable Smoked Obsidian Glass command palette (`⌘K` / `Ctrl+K`)
 * for jumping across portfolio sections, projects, experience roles, Uyuni lighting,
 * guided tour, and AI Brain Inspector.
 */
export default function CommandPalette({
  open,
  onClose,
  items = [],
  onSelect,
  closeOnEscape = true,
}) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);
  const optionRefs = useRef([]);
  const listboxId = useId();

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    inputRef.current?.focus();
  }, [open]);

  const filteredItems = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return (Array.isArray(items) ? items : []).filter((item) =>
      matchesQuery(item, tokens),
    );
  }, [items, query]);

  const safeIndex =
    filteredItems.length > 0
      ? Math.max(0, Math.min(activeIndex, filteredItems.length - 1))
      : -1;

  useEffect(() => {
    if (!open || safeIndex < 0) return;
    const activeEl = optionRefs.current[safeIndex];
    if (activeEl && typeof activeEl.scrollIntoView === "function") {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }, [open, safeIndex]);

  useEffect(() => {
    if (!open || !closeOnEscape) return;
    const handleEsc = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
        onClose?.();
      }
    };
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [open, closeOnEscape, onClose]);

  if (!open) return null;

  const activeItem = safeIndex >= 0 ? filteredItems[safeIndex] : null;

  const handleInputKeyDown = (e) => {
    if (e.isComposing || e.nativeEvent?.isComposing || e.keyCode === 229) return;

    if (e.key === "ArrowDown") {
      if (!filteredItems.length) return;
      e.preventDefault();
      setActiveIndex((safeIndex + 1) % filteredItems.length);
      return;
    }

    if (e.key === "ArrowUp") {
      if (!filteredItems.length) return;
      e.preventDefault();
      setActiveIndex(
        (safeIndex - 1 + filteredItems.length) % filteredItems.length,
      );
      return;
    }

    if (e.key === "Enter") {
      if (!activeItem) return;
      e.preventDefault();
      onSelect?.(activeItem);
      return;
    }

    if (e.key === "Escape" && closeOnEscape) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation?.();
      onClose?.();
    }
  };

  return (
    <div
      className="ae-cmd-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className="ae-cmd-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
      >
        <div className="ae-cmd-header">
          <FiSearch size={15} className="shrink-0 text-[#e2b878]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Jump to project, role, view, light mode, or action…"
            aria-label="Search commands"
            role="combobox"
            aria-expanded="true"
            aria-controls={listboxId}
            aria-activedescendant={
              activeItem ? `${listboxId}-${safeIndex}` : undefined
            }
            className="ae-cmd-input"
          />
          <kbd className="ae-cmd-kbd">⌘K</kbd>
          <button
            type="button"
            onClick={onClose}
            className="ae-icon-btn shrink-0"
            aria-label="Close command palette"
            title="Close (Esc)"
          >
            <FiX size={13} />
          </button>
        </div>

        <div id={listboxId} role="listbox" aria-label="Commands" className="ae-cmd-list">
          {filteredItems.length === 0 ? (
            <div className="ae-cmd-empty">
              No matching commands for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const prevGroup = idx > 0 ? filteredItems[idx - 1]?.group : null;
              const showGroup = item.group && item.group !== prevGroup;
              const isSelected = idx === safeIndex;

              return (
                <React.Fragment key={item.id || `${item.label}-${idx}`}>
                  {showGroup && (
                    <div className="ae-cmd-group" role="presentation">
                      {item.group}
                    </div>
                  )}
                  <button
                    ref={(el) => {
                      optionRefs.current[idx] = el;
                    }}
                    type="button"
                    id={`${listboxId}-${idx}`}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => onSelect?.(item)}
                    className={`ae-cmd-item ${
                      isSelected ? "ae-cmd-item--active" : ""
                    }`}
                  >
                    <div className="min-w-0 text-left">
                      <div className="truncate text-sm font-medium text-stone-100">
                        {item.label}
                      </div>
                      {item.subtitle && (
                        <div className="mt-0.5 truncate text-xs text-stone-400">
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                    <span className="ae-cmd-badge shrink-0">
                      {isSelected ? (
                        <FiCornerDownLeft size={11} className="text-[#e2b878]" />
                      ) : (
                        item.badge || item.group
                      )}
                    </span>
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="ae-cmd-footer">
          <span>
            <kbd className="ae-cmd-kbd">↑↓</kbd> Navigate
          </span>
          <span>
            <kbd className="ae-cmd-kbd">↵</kbd> Select
          </span>
          <span>
            <kbd className="ae-cmd-kbd">ESC</kbd> Close
          </span>
        </div>
      </div>
    </div>
  );
}
