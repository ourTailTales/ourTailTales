"use client";

import { useState } from "react";
import { BookOpen, Loader2 } from "lucide-react";

/**
 * A book's cover on the shelf, with a spinner over it until it has arrived.
 *
 * `src === null` is a book still being looked up, `undefined` one with no
 * cover saved, which gets the plain book icon instead of a spinner that would
 * never stop.
 */
export function CoverImage({ src }: { src: string | null | undefined }) {
  const [loaded, setLoaded] = useState(false);
  const waiting = src === null || (src !== undefined && !loaded);

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-[2px] bg-blush-wash">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived private signed URL
        <img
          src={src}
          alt=""
          // Already in the cache when the page is revisited, in which case
          // onLoad can fire before hydration and never reach React.
          ref={(image) => {
            if (image?.complete && image.naturalWidth > 0) setLoaded(true);
          }}
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
          className={`size-full object-cover transition-opacity duration-500 ${loaded ? "opacity-100" : "opacity-0"}`}
        />
      ) : null}
      {src === undefined ? (
        <div className="flex size-full items-center justify-center">
          <BookOpen aria-hidden className="size-10 text-peony" />
        </div>
      ) : null}
      {waiting ? (
        <div className="absolute inset-0 flex animate-pulse items-center justify-center bg-blush-wash">
          <Loader2 aria-hidden className="size-8 animate-spin text-rose" />
        </div>
      ) : null}
    </div>
  );
}
