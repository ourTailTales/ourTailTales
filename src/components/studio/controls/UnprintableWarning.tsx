"use client";

import { useMemo } from "react";

import { unprintableCharacters } from "@/lib/book/printable-text";

/**
 * Says which characters of a name or a title the printed book cannot draw.
 *
 * The book's fonts carry no emoji, and none of them Chinese or Japanese. The
 * print renderer leaves such a character out rather than printing an empty
 * box, which is better, and still a surprise on the cover of a book that has
 * already arrived. This says so while the customer is typing. It never stops
 * them: the screen shows the name as typed, and the choice is theirs.
 *
 * Reads a table, not the fonts, so it costs nothing to run on every keystroke.
 */
export function UnprintableWarning({
  text,
  id,
  className = "mt-1.5 text-xs leading-5 text-pink-deep",
  compact = false,
}: {
  text: string;
  /** For the field's `aria-describedby`, when it has one. */
  id?: string;
  className?: string;
  /** One short line, for a field with no room under it (the intake card). */
  compact?: boolean;
}) {
  const missing = useMemo(() => unprintableCharacters(text), [text]);
  if (missing.length === 0) return null;
  return (
    <p id={id} role="status" className={className}>
      {missing.join(" ")}{" "}
      {compact ? "won\u2019t print" : "won\u2019t appear in the printed book."}
    </p>
  );
}
