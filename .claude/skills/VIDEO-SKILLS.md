# Video skills for ourTailTales reels (installed 2026-11-02)

From "Insane GitHub Repos To Actually 10x Claude Video Editing". Decision notes: claude.ai project doc claude/reels-skill-stack.md.

| Skill | Source (commit) | Use |
|---|---|---|
| video-director | github.com/win4r/video-director (4747e5c), MIT | Rules + QA for every reel: scripts/check_timeline.py before render, scripts/qa_video.py after |
| earshot, real-sound | github.com/Leonxlnx/earshot (591fa3e), MIT | Sound effects made in code (sfx/kit, no models) and loudness/sync checks |
| huashu-motion | github.com/alchaincyf/huashu-motion (52467f9), MIT | Building new reel formats and original music (score first, cut on the beat) |

## One-time setup on this Mac
- earshot: `git clone https://github.com/Leonxlnx/earshot ~/tools/earshot && cd ~/tools/earshot && python3 -m venv .venv && .venv/bin/pip install -e .` (torch is large; `sfx`, `kit` and `measure` work without loading models).
- huashu-motion: needs Node 22+ and Chrome. `.claude/skills/huashu-motion/bin/om` falls back to `npx huashu-motion`. Optional real instruments: `npx huashu-motion samples build`.
- video-director scripts: Python 3 with numpy and Pillow, plus ffmpeg.

## The daily pipeline
The daily Instagram task does not install these. It uses the reel kit in
ourTailTales-etsy/marketing/reelkit.tgz, which bundles the video-director QA scripts, a bank of
earshot sounds and a library of original music tracks. See marketing/instagram/REELS.md.
