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

Fifteen themes, grouped in the picker as "Florals & seasons", "Just like
them", "Places we've been" and "Simple", the suggested one always shown first
with the reason:
- **Garden Party** (the default): soft peonies, daisies, lavender and leafy
  sprigs; blush, sage, lilac and butter on cream; dotted or ditsy-floral paper.
- **Wildflower Meadow**: for parks and countryside. Poppies, cornflowers,
  buttercups, chamomile, bees and a little blue butterfly; linen and kraft
  paper; a seed packet names each chapter's place. Sunny and airy, never
  Garden Party's roses and gingham.
- **Cozy Winter**: for the snow. Knitted snowflakes, fair-isle and plaid,
  mittens, cocoa, a sled, pine with red berries; cranberry, navy and cream; a
  knitted label names the place. Snug, never cold: snow only falls in
  chapters that had some.
- **Forget-Me-Not**: made for remembering (the book suggests it when the pet
  has died, unless two thirds of the chapters are in one kind of place). A
  soft watercolour sky, clouds, forget-me-nots, a faint rainbow, little stars,
  a feather, paw prints; an envelope sealed with a heart names the place. No
  churches, graves or wings. Gentle enough for a pet who is still here.
- **Sweet Dreams** ("Just like them"): for the napper and the cuddler. A
  sleepy crescent moon, puffy clouds, soft stars, a counting sheep, a jar of
  stars, moonflowers; lavender, periwinkle and butter on a dusk wash; a cloud
  label names the place. Rounded type, a soft hand.
- **Sweet Treats** ("Just like them"): for the playful, zoomy one. Cupcakes,
  sprinkles, bone and paw cookies, balloons, bunting, a lace doily naming the
  place, a cake only when a chapter is a celebration; raspberry, pink, mint and
  lemon. Never suggested for a book of remembering.
- **Seaside Summer**: for books mostly by the water. Shells, starfish, sea
  grass, little waves; coral, seafoam and sand; gingham and cabana stripes;
  postcards, "admit one" tickets, postmarks.
- **Lake Days**: for lakes and rivers. Dragonflies, cattails, lily pads, a
  red canoe, a dock, ducklings and a frog; lake blue, reed green and sunshine
  yellow; a pennant names the place, a "lake log" card carries the words.
- **Tropical Getaway**: for warm, sunny beaches. Hibiscus, palm fronds,
  monstera, pineapples, a flamingo float, a sunset; coral, raspberry and
  lagoon teal on cream; a ribbon banner names the place.
- **Cozy Woodland**: for trails, mountains and forests. Ferns, pine,
  mushrooms, acorns and leaves; moss, rust and mustard; grid and topographic
  papers; trail passes, wooden signs.
- **Café in the City**: for towns. Striped awnings, café cups, a croissant, a
  bicycle with flowers, a street lamp, café lights, a metro ticket; blush,
  black and warm gold. Every street is invented: no landmarks, shops or logos.
- **Desert Bloom**: for the desert. Flowering cacti and succulents, a big soft
  sun, mesas, a hummingbird, a road sign naming the place; terracotta, peach
  and sage.
- **Road Trip**: for books that went to many places. A camper van, a folded
  road map under the page, a dashed route with pins, a luggage tag ("bound
  for") and a mile marker numbering each chapter, signposts, a 70s sunset;
  rust, mustard and teal on kraft. Never suggested for a book of remembering.
- **Clean Classic** and **Clean Bold**: for owners who want no ornament.
  Never the default.

The book suggests a theme from where its chapters happened (the sea →
Seaside, warm tropical beaches → Tropical Getaway, lakes and rivers → Lake
Days, mountains and forests → Woodland, snow → Cozy Winter, desert → Desert
Bloom, city → Café, parks and countryside → Wildflower Meadow, four or more
different places with none in charge → Road Trip), then from the pet (a calm,
cuddly pet → Sweet Dreams; a playful, lively one → Sweet Treats), and
otherwise Garden Party. A book for a pet who has died is never offered Sweet
Treats or Road Trip.

**No two pages alike.** Every page of photographs is printed on a background
in its theme's character (a painted wash, petals or snow drifting, a torn
strip of patterned paper, a soft sky), and the next page takes the next one
along; ornaments gather in another corner and the kit is walked page by page.
Photographs are framed to their own shape (a portrait stands tall, a
landscape lies wide, cropped by at most a sixth about the middle) and cut to
the theme's frames: polaroid, rounded, oval, arch, scalloped, torn, stamp,
and now and then a soft heart.

**Every written line prints.** A page of photographs alone carries the line
written for it on a small label in the theme's card and hand face, along the
edge away from its flowers, with the date under it (just the date when nothing
was written). On a page of two with words, each photograph's line sits beside
that photograph. The closing page and the back cover end on the line written
for this pet (or "Always part of the story."), set smaller over two or three
lines when it runs long.

**Decoration fits the chapter.** Shells stay off mountains, snowflakes out of
July, cacti out of forests; where a theme's own pieces do not belong, the
chapter's place and season decorate it instead.

Every chapter also gets a small accent kit from its own scene (a beach chapter
in a Woodland book still gets shells and a postmark) and a sprig for its season.

**Places are the story.** Every chapter opener shows where and when it
happened ("Summer 2019 · Cannon Beach") on a place badge: a luggage tag, a
ticket, a trail pass or a postmark. The back cover collects the places the pet
has been.

**The cover is the theme's, in the owner's style.** Six cover styles, each a
composition the theme dresses in its own paper, type, tape and flowers:
Classic (the theme's own cover), Snapshot (one big taped polaroid, the name
written under it), Full photo (the photograph edge to edge under a torn paper
band tucked with flowers), Collage (the chapters' best photographs, scattered
and taped, never the cover photograph), Portrait (a tall arch or oval on a mat
of the theme's paper) and Monogram (the initial set large on a card plate over
patterned paper, with a small round photograph). Clean Classic and Clean Bold
draw the same six with no ornament. The back and the spine follow the front's
style. Nothing sits on the pet's face; a book of remembering takes the gentle
set and no stickers. Code: `src/lib/book/design/covers/`.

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

The site wears the same paper as the book: cream paper, soft florals, one warm
rose for the thing we want tapped. The tokens live in `src/app/globals.css`
(Tailwind `@theme`) and, for Stripe, email and PDF code, `src/lib/brand.ts`.

Primary:
Rose
`#B83F62`

Use for:
- Primary buttons (white text, 5.35:1)
- Links and focus rings
- Progress and active controls
- Key brand moments

Hover / pressed: Rose Deep `#9C3352`.

Florals (washes, stickers, flowers, tape; never as a text colour):
- Peony `#D77A8A`, Blush `#F4C7C3`, Peach `#F6CDB0`, Coral `#E0806C`
- Sage `#B4C8A6`, Leaf `#7E9F78`
- Lilac `#B9A3DA`, Butter `#F2D27E`, Sky (forget-me-not) `#9CB9E3`
- Each has a paler `-wash` for backgrounds behind text.

Neutrals:
- Ink `#3B2A31`: a warm plum-brown, not navy. Headings and body copy.
- Cream `#FCF7F2`: the page background everywhere (landing and the app).
- Card `#FFFDF9`: the brighter card stock that prints and notes sit on.
- White `#FFFFFF`: book pages and inputs.

Recommended overall visual ratio:
- 60% cream and card
- 20% ink
- 10% rose
- 10% florals

Rules:
- Pastels carry no text, and nothing lighter than Ink Soft sits on them.
- Shadows are tinted with ink (`--shadow-book`, `--shadow-lift`,
  `--shadow-print`), never grey or black.
- A form field's edge uses Field Line (3.3:1), not the decorative Line.

### Implementation tokens

The old class names (`bg-periwinkle`, `text-page-ink`…) are kept with the new
values so existing screens changed colour at once. New code uses the names that
say what the colour is.

| Token | Hex | Notes |
|-------|-----|-------|
| `--color-rose` (legacy `--color-periwinkle`) | `#B83F62` | Primary |
| `--color-rose-deep` (legacy `--color-periwinkle-deep`) | `#9C3352` | Hover / pressed, text on blush wash (6.0:1) |
| `--color-blush-wash` (legacy `--color-periwinkle-wash`) | `#FBEAE6` | Soft primary tint |
| `--color-peony` | `#D77A8A` | Decorative rose; too light for text |
| `--color-blush` / `--color-petal` | `#F4C7C3` | Floral wash |
| `--color-peach` / `-wash` | `#F6CDB0` / `#FDEEE2` | Floral wash |
| `--color-coral` | `#E0806C` | Small warm accents |
| `--color-sage` / `-wash` | `#B4C8A6` / `#EDF3E6` | Leaves, success tint |
| `--color-leaf` | `#7E9F78` | Stems and leaves |
| `--color-sage-deep` | `#4A6B45` | Success text (6.0:1 on white) |
| `--color-lilac` / `-wash` | `#B9A3DA` / `#F1EBF8` | Floral wash |
| `--color-lavender` | `#E9E0F5` | Chapter accents (legacy) |
| `--color-butter` / `-wash` | `#F2D27E` / `#FDF4DA` | Floral wash |
| `--color-sky` / `-wash` | `#9CB9E3` / `#E6EEF9` | The one cool note |
| `--color-memory-blue` | `#DCE6F5` | Placeholder fill (legacy) |
| `--color-pink` / `-deep` / `-wash` | `#E07A8F` / `#B03A5C` / `#FCE9EC` | Editor warnings |
| `--color-ink` | `#3B2A31` | Text (12.6:1 on cream) |
| `--color-ink-soft` | `#6A4C57` | Secondary text (7.1:1) |
| `--color-ink-faint` | `#785A64` | Helper text, metadata (5.7:1) |
| `--color-line` | `#E8D9D3` | Decorative borders |
| `--color-field-line` | `#9F8791` | Form field edges (3.3:1) |
| `--color-cream` / `--color-paper` | `#FCF7F2` | Page background |
| `--color-cloud` | `#FFF8F4` | Small inset callouts |
| `--color-card` | `#FFFDF9` | Cards, prints, notes |
| `--color-white` | `#FFFFFF` | Book pages, inputs |

The book's own colours come from its theme (see "Book design" above), not
from these tokens.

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

Handwriting:
Caveat (`--font-hand`)

Use for:
- Little notes, captions and arrows beside photos
- 20px or larger, never for instructions or prices

Use `next/font` for the site fonts (`src/app/layout.tsx`). The book's fonts
are chosen by its theme and embedded from `public/fonts/` (OFL only).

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
