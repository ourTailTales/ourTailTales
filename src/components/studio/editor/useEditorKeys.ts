"use client";

import { useEffect } from "react";

import { adjustElement, removeElement } from "@/components/studio/editor/actions";
import { selectedElement, useEditor, type EditSurface } from "@/components/studio/editor/surface";
import { track } from "@/lib/analytics";
import { redo, undo } from "@/store/editHistory";

/**
 * The editor from the keyboard: Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z (or Ctrl+Y)
 * undo and redo anywhere in the editor; with something selected, the arrow
 * keys nudge it (Shift for a bigger step), + and − size it, [ and ] turn it,
 * Delete or Backspace takes it off the page, Enter opens its words, and
 * Escape lets go.
 *
 * Listened for before the book's own arrow keys, which turn the page: with
 * something selected, an arrow key moves it instead.
 */
export function useEditorKeys(surface: EditSurface | null, enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent): void => {
      // A dialog open over the editor has the keyboard to itself.
      if (document.querySelector('[aria-modal="true"]')) return;
      const target = event.target as HTMLElement | null;
      const typing = Boolean(target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable));
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (mod && !event.altKey && (key === "z" || key === "y")) {
        if (typing) return;
        event.preventDefault();
        event.stopPropagation();
        if (key === "y" || event.shiftKey) redo();
        else if (undo()) track("edit_undone", { how: "keyboard" });
        return;
      }
      if (typing || mod || event.altKey) return;
      const { slideKey, selected, select, setPanel } = useEditor.getState();
      const element = selectedElement(surface, slideKey, selected);
      if (!element || !surface) return;
      // Only from the page and its tools, never from the filmstrip or a panel's own controls.
      const inScope = !target || target === document.body || Boolean(target.closest("[data-editor-scope]"));
      if (!inScope) return;
      const onElement = Boolean(target?.closest("[data-element]"));
      const step = event.shiftKey ? 0.02 : 0.004;
      let handled = true;
      switch (event.key) {
        case "ArrowLeft":
          adjustElement(surface, element, { dx: -step });
          break;
        case "ArrowRight":
          adjustElement(surface, element, { dx: step });
          break;
        case "ArrowUp":
          adjustElement(surface, element, { dy: -step });
          break;
        case "ArrowDown":
          adjustElement(surface, element, { dy: step });
          break;
        case "+":
        case "=":
          adjustElement(surface, element, { factor: 1.05 });
          break;
        case "-":
        case "_":
          adjustElement(surface, element, { factor: 1 / 1.05 });
          break;
        case "[":
          adjustElement(surface, element, { turn: -5 });
          break;
        case "]":
          adjustElement(surface, element, { turn: 5 });
          break;
        case "Delete":
        case "Backspace":
          removeElement(surface, element);
          break;
        case "Escape":
          select(slideKey!, null);
          break;
        case "Enter":
          if (onElement && element.kind === "text") setPanel("words");
          else handled = false;
          break;
        default:
          handled = false;
      }
      if (handled) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [surface, enabled]);
}
