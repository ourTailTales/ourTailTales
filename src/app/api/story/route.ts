import { z } from "zod";

import { resolveStoryProvider } from "@/lib/ai/provider";
import { recordAiUsage } from "@/lib/ai/usage";
import { generateCheckedStory } from "@/lib/story/guard";
import { routeError } from "@/lib/env";
import { GLOBAL_SUBJECT, LIMITS, enforceRateLimit } from "@/lib/rate-limit";

/**
 * Chapter title and blurb generation.
 *
 * This handler knows nothing about which model writes the copy — it validates
 * the chapter, hands it to whichever provider `AI_PROVIDER` names, checks what
 * came back against the prompts' own examples and the rest of the book, and
 * returns the draft. The provider key stays in this process; the representative
 * thumbnails are forwarded to the model and never written to disk or Supabase.
 */

/**
 * A vision call with four thumbnails attached routinely runs past the
 * platform default, and this route had no budget declared at all, so chapters
 * came back as 504s at the single most expensive moment in the funnel.
 */
export const maxDuration = 60;

/** The opening photograph and up to sixty page thumbnails: every photograph a chapter's pages can hold. */
const MAX_THUMBNAILS = 61;
/** One picture as a data URL. A 512px opener is ~60 KB of base64; this is generous. */
const MAX_THUMBNAIL_CHARS = 1_000_000;
/** All of them together, well under the platform's 4.5 MB body limit. */
const MAX_THUMBNAIL_TOTAL_CHARS = 3_500_000;

const requestSchema = z.object({
  petName: z.string().max(80),
  species: z.string().max(40).optional(),
  stillHere: z.boolean().optional(),
  // Capped tight: it is one line about a pet, and anything longer arriving
  // here is not that.
  notes: z.string().max(240).optional(),
  lifespan: z.string().max(40).optional().default(""),
  dateLabel: z.string().max(60).optional().default(""),
  // The photographs' dates are not known (no camera dates): the writer names
  // no season or year and the label comes back empty.
  datesUnknown: z.boolean().optional(),
  // Where this period sits in the book, so the first one can read as a
  // homecoming and later ones don't start the story over.
  chapterNumber: z.number().int().positive().max(100).optional(),
  chapterCount: z.number().int().positive().max(100).optional(),
  profile: z
    .object({
      appearance: z.string().max(300),
      accessories: z
        .array(z.object({ item: z.string().max(60), color: z.string().max(60) }))
        .max(8),
      motifs: z.array(z.string().max(80)).max(8),
    })
    .optional(),
  photoCount: z.number().int().nonnegative(),
  selectedCount: z.number().int().nonnegative(),
  places: z
    .array(
      z.object({
        // Capped like the other free-text fields: these reach the Gemini
        // prompt directly, and a real city/region/country name is never
        // anywhere near this long.
        city: z.string().max(80).optional(),
        region: z.string().max(80).optional(),
        country: z.string().max(80).optional(),
      }),
    )
    .max(5)
    .default([]),
  seasons: z.array(z.string().max(60)).max(4).default([]),
  // The opening photograph, then a small picture of every photograph on the
  // chapter's pages so each page's line is written from what is on it. A
  // chapter holds at most thirty (`PHOTOS_PER_CHAPTER_TARGET.max`); the cap
  // leaves room past that for a chapter a customer has added photos to. Each
  // picture is held to what a 512px opener or a 256px page thumbnail
  // actually weighs, and all of them together to what fits comfortably
  // under the platform's 4.5 MB request limit.
  thumbnails: z
    .array(z.string().max(MAX_THUMBNAIL_CHARS))
    .max(MAX_THUMBNAILS)
    .default([])
    .refine(
      (thumbnails) => thumbnails.reduce((sum, thumbnail) => sum + thumbnail.length, 0) <= MAX_THUMBNAIL_TOTAL_CHARS,
    ),
  // Facts about the chapter's photographs, for grouping them onto pages.
  // Capped at the most a chapter can hold.
  photos: z
    .array(
      z.object({
        i: z.number().int().nonnegative().max(200),
        on: z.string().max(10).optional(),
        place: z.string().max(80).optional(),
        orientation: z.enum(["portrait", "landscape", "square"]),
      }),
    )
    .max(60)
    .optional(),
  // Which of those the attached pictures are, after the opening one. A list
  // that does not match the pictures one for one is ignored downstream
  // (`picturedNumbers`), and the pictures then go unlabelled.
  spotlight: z.array(z.number().int().positive().max(200)).max(MAX_THUMBNAILS).optional(),
  pictured: z.array(z.number().int().positive().max(200)).max(MAX_THUMBNAILS).optional(),
  // The book in outline, so this chapter is written as one of a set. Client
  // supplied, so every string is capped and the list held to the most
  // chapters a book can have.
  book: z
    .object({
      chapters: z
        .array(
          z.object({
            n: z.number().int().positive().max(100),
            dates: z.string().max(60),
            places: z.array(z.string().max(80)).max(3).optional(),
            photos: z.number().int().nonnegative().max(1000),
            gapDays: z.number().int().nonnegative().max(100_000).optional(),
            title: z.string().max(80).optional(),
            // The whole introduction, so a later chapter can avoid its phrases.
            opening: z.string().max(600).optional(),
            angle: z.string().max(80).optional(),
            otherAnimal: z.boolean().optional(),
          }),
        )
        .max(50),
    })
    .optional(),
  pageBudget: z
    .object({
      min: z.number().int().min(1).max(20),
      max: z.number().int().min(1).max(20),
    })
    .optional(),
  // What the rest of the book already said, so this chapter is not the one
  // that reaches for the same line again — named in the prompt, and enforced
  // on the captions and title that come back. Client-supplied, so capped at
  // what a fifty-chapter book could actually produce.
  alreadyUsed: z
    .object({
      titles: z.array(z.string().max(80)).max(50),
      captions: z.array(z.string().max(120)).max(500),
    })
    .optional(),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const limited = await enforceRateLimit(request, LIMITS.story);
    if (limited) return limited;

    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json(
        { error: "That chapter could not be read." },
        { status: 400 },
      );
    }

    const provider = await resolveStoryProvider();
    // Everybody together, so a pool of addresses cannot run the bill up.
    // Counted only for a request that is about to reach the model. It used
    // to be counted first, so a script posting empty bodies, which never cost
    // a model call, could use up the whole day's ceiling for nothing and
    // turn every real customer away until midnight UTC.
    const ceiling = await enforceRateLimit(request, LIMITS.storyDaily, GLOBAL_SUBJECT, {
      failClosed: true,
    });
    if (ceiling) return ceiling;

    // Checked after it is written: a line the prompts quote as an example, a
    // caption the book already has, or one repeated within this chapter never
    // leaves this route (`lib/story/guard`).
    const draft = await generateCheckedStory(provider, parsed.data, request.signal, {
      onUsage: (usage) => void recordAiUsage(request, usage),
    });

    return Response.json(draft);
  } catch (error) {
    return routeError(error, "Story generation failed.");
  }
}
