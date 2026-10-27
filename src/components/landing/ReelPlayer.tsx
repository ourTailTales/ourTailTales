"use client";

import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";

import { Orn } from "@/components/landing/Orn";

/**
 * The film in `ReelSection`, and the only part of it that runs in the
 * browser. (The section's buttons stay on the server: `CtaButton` decides
 * between "Make their book" and the pre-launch label from server-only
 * environment, which a client component cannot read.)
 *
 * It must not cost the first screen anything:
 * - Nothing but the poster (about 35 KB) loads until the film is within
 *   200 px of the screen. Then only its metadata; the rest streams as it plays.
 * - It plays muted, inline and looping while at least half on screen, and
 *   pauses when scrolled away. There is a pause button (WCAG 2.2.2) and a
 *   sound button. Once paused by hand it stays paused.
 * - With reduced motion it never starts by itself; the poster waits with a
 *   play button.
 */
const SRC = "/marketing/reel.mp4";
const POSTER = "/marketing/reel-poster.webp";

export function ReelPlayer() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  /** Paused on purpose: scrolling back must not start it again. */
  const heldRef = useRef(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) heldRef.current = true;

    // Without IntersectionObserver the poster waits; the play button loads it.
    if (typeof IntersectionObserver === "undefined") return;

    // Start fetching just before it arrives, not on page load.
    const loader = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          loader.disconnect();
        }
      },
      { rootMargin: "200px 0px" },
    );
    // Plays only while mostly on screen, so it never runs unseen.
    const player = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.intersectionRatio >= 0.5);
        if (!visible) {
          if (!video.paused) video.pause();
          return;
        }
        if (heldRef.current) return;
        video.play().catch(() => {
          // Autoplay refused (data saver, an old browser): the play button is there.
        });
      },
      { threshold: [0, 0.5] },
    );
    loader.observe(video);
    player.observe(video);
    return () => {
      loader.disconnect();
      player.disconnect();
    };
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (!near) {
      // Pressed before it came near (no IntersectionObserver): attach it now
      // rather than waiting a render for the src.
      video.src = SRC;
      setNear(true);
    }
    if (video.paused) {
      heldRef.current = false;
      video.play().catch(() => {});
    } else {
      heldRef.current = true;
      video.pause();
    }
  };

  const toggleSound = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
    // Turning the sound on is a clear wish to watch it.
    if (!video.muted && video.paused) {
      heldRef.current = false;
      video.play().catch(() => {});
    }
  };

  return (
    <figure className="relative mx-auto w-[min(72vw,19rem)] md:w-[20rem]">
      <Orn name="posy" className="pointer-events-none absolute -left-14 bottom-12 z-20 w-32 rotate-[-10deg]" />
      <Orn name="butterfly" className="ott-float pointer-events-none absolute -right-6 top-10 z-20 w-12" style={{ "--r": "12deg" } as CSSProperties} />
      <div className="relative overflow-hidden rounded-[2.2rem] border-[6px] border-card bg-card shadow-book">
        <video
          ref={videoRef}
          src={near ? SRC : undefined}
          poster={POSTER}
          width={720}
          height={1280}
          muted
          loop
          playsInline
          preload={near ? "metadata" : "none"}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          aria-label="A short film of ourTailTales on a phone: photos of a dog are added, the book is made, and its pages turn. It ends with: Start with a free preview, ourtailtales.com."
          className="block aspect-[9/16] h-auto w-full bg-cream object-cover"
        />
        <div className="absolute bottom-3 right-3 flex gap-2">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? "Pause the film" : "Play the film"}
            className="flex size-11 items-center justify-center rounded-full bg-white/90 text-ink shadow-lift backdrop-blur transition-colors hover:bg-white"
          >
            {playing ? <Pause aria-hidden className="size-5" /> : <Play aria-hidden className="size-5 translate-x-px" />}
          </button>
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={!muted}
            aria-label={muted ? "Turn the sound on" : "Turn the sound off"}
            className="flex size-11 items-center justify-center rounded-full bg-white/90 text-ink shadow-lift backdrop-blur transition-colors hover:bg-white"
          >
            {muted ? <VolumeX aria-hidden className="size-5" /> : <Volume2 aria-hidden className="size-5" />}
          </button>
        </div>
      </div>
      <figcaption className="ott-hand mt-4 text-center text-xl text-rose">
        {muted ? "tap the speaker for the piano ♪" : "a little Chopin, for Biscuit ♪"}
      </figcaption>
    </figure>
  );
}
