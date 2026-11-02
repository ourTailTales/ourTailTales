"use client";

import { useState } from "react";
import { Download, Loader2, Smartphone, Square } from "lucide-react";

import {
  SHARE_IMAGES,
  renderShareImage,
  shareFileName,
  type ShareKind,
} from "@/lib/share/share-images";

/**
 * Two images to share a bought book with: a phone wallpaper and a square
 * cover image. Made in the browser from the cover photo when a button is
 * tapped, then saved like any download.
 */
export function ShareImages({
  coverUrl,
  petName,
  className = "",
}: {
  /** A short-lived link to the book's cover photo. */
  coverUrl: string;
  petName: string;
  className?: string;
}) {
  const [busy, setBusy] = useState<ShareKind | null>(null);
  const [failed, setFailed] = useState(false);

  async function save(kind: ShareKind) {
    setBusy(kind);
    setFailed(false);
    try {
      const blob = await renderShareImage({ coverUrl, petName, kind });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = shareFileName(petName, kind);
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (error) {
      console.error("[ourTailTales] Share image failed", error);
      setFailed(true);
    } finally {
      setBusy(null);
    }
  }

  const button = (kind: ShareKind, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => void save(kind)}
      disabled={busy !== null}
      className="ott-btn-soft disabled:opacity-60"
    >
      {busy === kind ? <Loader2 aria-hidden className="size-4 animate-spin" /> : icon}
      {SHARE_IMAGES[kind].label}
      <Download aria-hidden className="size-4" />
    </button>
  );

  return (
    <section className={`ott-card p-5 sm:p-7 ${className}`} aria-labelledby="share-images-heading">
      <h2 id="share-images-heading" className="font-display text-xl font-bold text-ink">
        Show them off
      </h2>
      <p className="mt-1.5 max-w-prose text-base leading-7 text-ink-soft">
        Two images made from your book&rsquo;s cover photo. One for your phone&rsquo;s
        lock screen, one square to post.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {button("wallpaper", <Smartphone aria-hidden className="size-4" />)}
        {button("square", <Square aria-hidden className="size-4" />)}
      </div>
      {failed ? (
        <p role="alert" className="mt-3 text-sm leading-6 text-rose-deep">
          That image could not be made just now. Please try again in a moment.
        </p>
      ) : null}
    </section>
  );
}
