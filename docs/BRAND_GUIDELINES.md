# ourTailTales Brand Guidelines

Brand name:
ourTailTales

Website:
ourtailtales.com

Brand line:
“Their life, in chapters.”

## Brand direction

ourTailTales should feel:
- Warm
- Pretty
- Personal
- Playful, with a soft heart
- Hopeful
- Trustworthy

Our customers are mostly women who love cute, flowery, pretty things: pressed
flowers, washi tape, scrapbooks, little stamps and handwritten notes. The book
is the product, and it should look like something they would have made
themselves on their best afternoon, about the pet who lived it and the places
they went together.

The customer's real photos and memories are still the emotional centerpiece.
Everything around them is there to frame them, never to cover them.

Avoid:
- Funeral-like styling, heavy black memorial aesthetics
- Angel wings, halos, rainbow-bridge clichés (also in memorial books)
- Grungy textures: kraft, cardboard, coffee stains, distressed overlays
- Stock clip art or marketplace sticker packs (their licences usually forbid
  print-on-demand resale, and they make every book look the same)
- Paw prints as wallpaper; one small paw now and then is fine
- Sad stock photography
- Making AI the visual or emotional centerpiece

## Book design: a pretty scrapbook that adapts to the pet

**The book's look follows the pet and their places.** A book has one theme,
chosen from the pet's character (read from their photos) and where their
chapters happened. The owner sees the suggestion first and can switch with one
tap. Code: `src/lib/book/design/` (`resolveTheme`, `suggestTheme`, `sceneOf`),
vocabulary in `src/types/theme.ts`.

Themes:
- **Garden Party** (the default): soft peonies, daisies, lavender and leafy
  sprigs; blush, sage, lilac and butter on cream; dotted or ditsy-floral paper.
- **Seaside Summer**: for books mostly by the water. Shells, starfish, sea
  grass, little waves; coral, seafoam and sand; gingham and cabana stripes;
  postcards, "admit one" tickets, postmarks.
- **Cozy Woodland**: for trails, mountains, forests and autumn. Ferns, pine,
  mushrooms, acorns and leaves; moss, rust and mustard; grid and topographic
  papers; trail passes, wooden signs.
- **Clean Classic** and **Clean Bold**: for owners who want no ornament.
  Never the default.

Every chapter also gets a small accent kit from its own scene (a beach chapter
in a Woodland book still gets shells and a postmark) and a sprig for its season.

**Places are the story.** Every chapter opener shows where and when it
happened ("Summer 2019 · Cannon Beach") on a place badge: a luggage tag, a
ticket, a trail pass or a postmark. The back cover collects the places the pet
has been.

**The book's colors are the pet's too.** The theme's palette is merged with the
palette chosen for the pet (their collar, harness or coat,
`src/lib/book/palette.ts`); the pet's signature accessory color recurs as one
accent or sticker in every theme. Print-safe always: near-white paper, 7:1 body
text, 4.5:1 captions.

Allowed in the book:
- Prints with white borders and polaroid edges, tilted by hand (under 4°),
  held with washi tape or photo corners
- Patterned papers: gingham, stripes, dots, grids, ditsy florals, topographic
  lines
- Flowers, leaves and botanicals, generous at corners and edges, bleeding off
  the page
- Stamps, postmarks, tickets, tags, labels, scalloped and ticket-notched
  shapes
- Stickers: hearts, stars, sparkles, bows, and small scene stickers; 2 to 7 a
  page depending on the theme
- Handwritten captions in a legible hand face; script faces only at display
  size
- Memorial books (the pet has passed): a gentler tone with forget-me-nots and
  rosemary, fewer stickers, a closing wreath

Never:
- Anything over the pet's face
- Ornaments over photos or text, or words closer than 0.5" to the trim
- Fonts that are not open-licensed (OFL) or not embedded in the print file
- Ornament art we do not own: all of it is drawn for ourTailTales

## Official colors

Primary:
Chapter Periwinkle
`#5B68C8`

Use for:
- Primary CTA buttons
- Links
- Progress indicators
- Active controls
- Key brand moments

Secondary:
Memory Blue
`#C9D8FA`

Use for:
- Dropzones
- Cards
- Soft backgrounds
- Upload areas

Keepsake Lavender
`#E2D7F5`

Use for:
- Chapter accents
- Secondary highlights
- Soft decorative fields

Quiet Sage
`#C9DED7`

Use for:
- Success states
- Positive/supportive UI
- Secondary accents

Warm Petal
`#EDB8AA`

Use sparingly:
- Small warm accent
- Never use as the dominant interface color

Neutrals:

Ink
`#252A3A`

Use for:
- Headings
- Body copy
- High contrast text

Cream
`#FAF7F2`

Use as:
- Main page/app background (landing page and the book-creation app)
- The warm off-white behind the hero, How it works, testimonials, FAQ, footer, and the whole `/create` editor

Cloud
`#F7F8FC`

Use for:
- Small inset callouts and secondary surfaces that should read as a step cooler than the page (e.g. an info box sitting on Cream)
- Not the page background — see Cream above

White
`#FFFFFF`

Recommended overall visual ratio:
- 60% Cream / white
- 20% Ink
- 12% Periwinkle
- 8% supporting pastels

Primary buttons:
`#5B68C8` background
white text

Do not put light text directly on pastel backgrounds unless contrast is accessible.
Pastel surfaces should usually use Ink text.

### Implementation tokens

CSS / Tailwind (`src/app/globals.css`) and TypeScript (`src/lib/brand.ts`):

| Token | Hex | Notes |
|-------|-----|-------|
| `--color-periwinkle` | `#5B68C8` | Primary |
| `--color-periwinkle-deep` | `#4A56B0` | Hover / pressed |
| `--color-periwinkle-wash` | `#EEF1FB` | Soft primary tint |
| `--color-memory-blue` | `#C9D8FA` | Soft surfaces |
| `--color-lavender` | `#E2D7F5` | Chapter accents |
| `--color-sage` | `#C9DED7` | Success wash |
| `--color-sage-deep` | `#3F6B5C` | Success text (accessible) |
| `--color-petal` | `#EDB8AA` | Sparse warm accent |
| `--color-ink` | `#252A3A` | Text |
| `--color-ink-soft` | `#5A6070` | Secondary text |
| `--color-ink-faint` | `#8B91A0` | Metadata |
| `--color-line` | `#D5DCEB` | Borders |
| `--color-cream` | `#FAF7F2` | Page background (landing + app) |
| `--color-cloud` | `#F7F8FC` | Small inset callouts only |
| `--color-white` | `#FFFFFF` | Cards, book pages |

## Typography

Display / editorial:
Merienda

Use for:
- Hero headings
- Chapter titles
- Emotional statements
- Book titles
- Major section headings
- Brand wordmark

Product/UI/body:
Inter

Use for:
- Navigation
- Instructions
- Forms
- Buttons
- Pricing
- Metadata
- Body copy
- Checkout UI

Recommended web hierarchy:

H1:
Merienda
48–64px desktop
responsive down appropriately on mobile

H2:
Merienda
32–40px

Body:
Inter Regular
16–18px

Buttons / UI:
Inter SemiBold
14–16px

Metadata:
Inter Medium
12–14px
Ink with reduced opacity

Use `next/font` for both fonts (`src/app/layout.tsx`).

## Shape and interface language

Web cards and dropzones:
- 16–24px border radius
- thin 1px borders
- restrained shadows
- no glassmorphism
- no heavy gradients
- no excessive decoration

Book pages follow the book design section above.

Rule:
If a design element competes with the customer's pet photo, move it or remove it.

## Photography

Prioritize genuine candid pet photography:
- couch naps
- walks
- car rides
- family moments
- outdoor trips
- imperfect phone photos

Real-life imagery is preferable to polished stock imagery.

## Logo

Primary mark:
`public/branding/logo.png` (master, 2000×2000)

Web-optimized:
`public/branding/logo-512.png`

Use the book-with-paw mark alongside the wordmark `ourTailTales` in site headers via `BrandMark`.

Do:
- Pair logo + wordmark in navigation/headers
- Keep generous clear space around the mark
- Use the transparent PNG on Cream / white / soft pastel surfaces

Don’t:
- Recolor the mark arbitrarily
- Stretch or crop the book
- Place the logo heavily inside printed book page layouts (photos stay the focus)
- Use the logo as a repeating decorative pattern

App icons are generated from the same mark (`src/app/icon.png`, `src/app/apple-icon.png`).

## Icons

Use one consistent simple line-icon family.

Suitable icon concepts:
- book
- image/photo
- location pin
- sparkle
- heart

Small hand-drawn florals and doodles from the book themes may decorate the
site too. Avoid stock cartoon pet iconography.

## Brand voice

Warm, direct and specific.

Write like someone helping organize meaningful memories, not like a grief counselor.

Preferred language:
- “their story”
- “their life”
- “the moments you shared”
- “keep their story close”

Keep copy concise.

Avoid:
- manipulative urgency around loss
- overly dramatic grief language
- constant mentions of AI
- technical AI terminology in customer-facing copy

AI helps organize the story.
The pet and the customer's memories are the product.

## Capitalization

Always:

- Brand: `ourTailTales`
- Domain: `ourtailtales.com`

Never: Our Tail Tales, Tail Tales, OurTailTales (as display brand).
