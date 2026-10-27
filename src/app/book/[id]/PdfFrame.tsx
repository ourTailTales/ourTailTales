"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

/**
 * The book's PDF in the page, with a spinner over the frame until the
 * browser's viewer has it. A whole book is a few megabytes, and a blank white
 * box for that long reads as broken.
 */
export function PdfFrame({ title, src }: { title: string; src: string }) {
  const [loaded, setLoaded] = useState(false);

  // A frame that finished before hydration never reports it to React, and
  // a spinner that never stops is worse than none.
  useEffect(() => {
    const timer = window.setTimeout(() => setLoaded(true), 8000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="relative h-[72dvh] min-h-[34rem] w-full overflow-hidden rounded-xl bg-white shadow-[0_8px_24px_-12px_rgb(59_42_49/0.35)]">
      <iframe
        title={title}
        src={src}
        onLoad={() => setLoaded(true)}
        className="size-full"
      />
      {loaded ? null : (
        <div
          role="status"
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white text-ink-soft"
        >
          <Loader2 aria-hidden className="size-8 animate-spin text-rose" />
          <p className="text-sm">Opening your book…</p>
        </div>
      )}
    </div>
  );
}
