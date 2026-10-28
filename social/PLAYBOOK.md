# Social engine playbook

What every scheduled run does. Instagram handle: **@getourtailtales** (TikTok: same
handle unless told otherwise). Runs fire twice a day, 6:47 am and 2:47 pm US Eastern, one
finished reel per run, so a reel is ready before each posting window (about 9 am and
6 pm ET).

## Rules that never bend
- **Brand first.** Read `docs/BRAND_GUIDELINES.md` every run; it changes. Since 27 Oct:
  warm, pretty, personal, playful with a soft heart; a rose (`#B83F62`) and floral
  scrapbook look; the audience is mostly women who love cute, flowery, pretty things.
  No rainbow bridge, angel wings, halos, sad stock, funeral styling, AI as the hero,
  paw-print wallpaper. A trend that needs any of those gets adapted or skipped.
- **Use our own product footage.** `public/marketing/reel.mp4` (the app demo film, 9:16),
  `public/marketing/book/themes/<theme>-{opener,photos}.webp` (one chapter in all 15
  book themes) and `public/marketing/book/*.webp` are ours; the dog photos inside them
  are CC0 stand-ins and "Biscuit" is fictional (`public/marketing/CREDITS.md`).
- **Model, don't copy.** Take a high performer's structure (hook, pacing, format, text
  rhythm), never its footage, voice or exact wording. Every frame is ours.
- **No copyrighted music baked in.** The baked version uses a CC BY / CC0 track from
  `engine/music/tracks.json` (credit it). Trending songs go in through the app's audio
  picker on the `-no-music` version.
- **Only true claims.** Product facts come from the code/site: free preview of the story in
  minutes, no credit card; hardcover is ordered after reading it; Video Memory pages
  with a printed QR code; custom cover with photo, name and years. Check
  `src/components/landing/Faq.tsx` and `src/lib/pricing.ts` before quoting a price.
- **Customers' pets only with permission.** Footage in `social/footage/` is cleared to
  use; anything else isn't.

## The bar every reel has to clear
The first two reels (26 Oct, a and b) failed this: slow slideshows of stills, a brand
ad look and a logo end card. Nobody stops scrolling for that. Every reel now has to:
- **Move in frame 0.** Open on a pet in motion (a clip, never a still or a title card).
- **Hook by 0.3 s.** At most 8 words of on-screen text that open a loop: a count, a
  promise, a POV, a "wait for it" ("Every dog's life has the same 5 chapters").
- **Cut every 0.8–1.5 s.** Hard cuts with a punch-in (`"punch": 0.07`), 7–15 s total,
  and the last frame should loop cleanly back into the first.
- **Look native, not like an ad.** Captions in `inter-black`, white, `stroke` 6–7,
  size 68–80, in the top third. Brand fonts and cream cards only where the trend's own
  style calls for them. No logo end card: the brand lives in the payoff frame
  ("ourTailTales | link in bio").
- **Entertain first; the book is the payoff.** The product shows up in the last 2–3 s
  as the punchline or reveal, never as the subject from the start.
- **Ride a real, current trend or sound.** Name the specific format and the exact
  sound from this week's scan. The `-no-music` file with that sound added in the app is
  the main deliverable; the baked version is the fallback.
- **Give a reason to comment, share or save** ("Which chapter is yours on?", "Send
  this to the person whose dog…").
- **Pass the stranger test.** Would someone who has never heard of ourTailTales stop for
  this? If not, redo it before shipping.

Until our own footage arrives, use Mixkit stock clips (`engine/stock/clips.json`, free
commercial licence). Talk about pets in general ("every dog") and never present a stock
pet as ours or a customer's.

## Each run
1. **Sync.** `git fetch origin main <branch>` and merge `origin/main` (footage lands on
   `main`). Read `social/log.md`: recent reels, formats used, trend notes, comment titles
   owed.
2. **Scan.** Fresh WebSearch for: this week's Instagram Reels trends (Later's weekly
   roundup, SocialBee's trending songs), TikTok pet trends, what pet / pet-keepsake /
   photo-book / scrapbook accounts are doing, and seasonal hooks (holidays, gifting
   windows, National Dog/Cat Days). Log the useful finds with sources in `log.md`.
3. **Pick one concept.** Score candidates on: hook in the first second, a reason to
   comment, share or save, brand fit, and footage we actually have. Don't repeat a
   format used in the last 7 days. Rotate pillars: *story/emotion*, *playful/comment
   bait*, *product proof* (the book itself, the making of it), *trend remix*, *gift angle*.
4. **Footage.** Prefer real clips and photos from `social/footage/` over mockups. Note in
   `log.md` which files each reel used so they aren't over-repeated.
5. **Build.** Write `social/reels/<YYYY-MM-DD>-<am|pm>/spec.json` and render:
   `python3 -I social/engine/reel.py social/reels/<id>/spec.json`.
6. **Check.** Look at the contact sheet and 3–5 key frames: hook visible by 0.5 s, text
   inside the safe area and on screen long enough to read, nothing covering a pet's face,
   end card with the call to action. Fix and re-render until it's right.
7. **Write `caption.md`** next to the spec (template below).
8. **Ship.** Append the reel to `log.md`, commit (specs, captions, log; never the mp4s,
   which are gitignored and re-renderable), push, then send the user the mp4s, the cover
   and the caption file, with a push notification naming the reel and its post time.

## caption.md template
- **Post at:** day and time (ET)
- **Instagram caption:** hook line, one or two lines of story, a question that invites
  comments, call to action (link in bio). Then exactly **5 hashtags** (Instagram's cap):
  1 broad, 2 niche, 1 community, `#ourtailtales`.
- **TikTok caption:** keyword-rich sentence (TikTok search reads it), 4–6 hashtags.
- **Sound:** the trending sound to add in the app on the `-no-music` file, where to start
  it, and a fallback. Note business accounts only get Meta's licensed library.
- **On-screen text** (for accessibility), **alt text**, **pinned comment**, **music
  credit** for the baked version.

## Spec format (`engine/reel.py`)
```jsonc
{
  "id": "2026-10-27-am",
  "concept": "one line",
  "music": {"track": "heartwarming", "start": 0},   // key in engine/music/tracks.json
  "xfade": 0.35,                                     // crossfade between scenes, s
  "cover_t": 1.8,                                    // time of the cover frame
  "scenes": [
    {"dur": 3.0, "bg": "cream", "layers": [ ... ]}  // layers drawn bottom to top
  ]
}
```
Colors are brand tokens (`rose`, `rose-deep`, `blush-wash`, `peony`, `blush`, `peach`,
`coral`, `sage`, `leaf`, `lilac`, `butter`, `sky`, `ink`, `ink-soft`, `cream`, `card`,
`white`; the old `periwinkle`/`memory-blue`/`lavender`/`petal` names map onto them) or `#RRGGBB[AA]`. Fonts: `merienda` (headlines),
`merienda-regular`, `caveat` (handwriting), `cormorant-italic` (literary lines),
`inter` / `inter-semibold` (small UI text), `inter-black` / `inter-extrabold` (native reel captions). Positions are fractions of the frame.

| layer | keys |
|---|---|
| `clip` | `src` (video; `social/engine/stock/<id>.mp4` auto-downloads), `start` s, `speed` (0.5 = slow-mo), `focus` [x,y] crop position, `punch`, `scrim` |
| `full` | `src` (image), `crop` [x0,y0,x1,y1], `focus`, `zoom` [from,to], `punch`, `scrim` {color, top, bottom} |
| `print` | photo as a print: `src`, `crop`, `w`, `caption` (handwritten), `tape` color, `tilt`, `spin`, `x`, `y`, `in`, `scale` |
| `scrap` | flat pale paper scrap behind a print: `color`, `w`, `h`, `x`, `y`, `tilt` |
| `bar` | progress bar for "loading" formats: `from`, `to` (percent), `y`, `w`, `h`, `color`, `track`, `fill` (s to fill), `size` (label) |
| `logo` | `w`, `x`, `y`, `in` |
| `text` | `text` (`\n` breaks), `font`, `size`, `color`, `y`, `maxw`, `anim` (`rise`, `words`, `type`, `none`), `in`, `out`, `stagger`, `cps`, `box` + `pad` + `radius`, `shadow`, `stroke` + `stroke_color` (native outline), `leading`, `valign` |

Safe area: text between x 90–930 and y 230–1520 (Instagram's header, caption and button
column cover the rest). Horizontal clips are cropped to the middle third, so check that the
pet is in the shot (contact sheet) and set `focus` if not. Fonts can't draw emoji; keep emoji to the captions.
