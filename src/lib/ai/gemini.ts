import {
  GoogleGenAI,
  MediaResolution,
  ThinkingLevel,
  Type,
  type Part,
  type Schema,
} from "@google/genai";

import { PROFILE_SYSTEM_PROMPT, buildProfilePrompt } from "@/lib/ai/profile-prompt";
import { SUGGESTED_THEMES } from "@/lib/ai/themes";
import {
  buildStoryPrompt,
  picturedNumbers,
  soundsLikeACaption,
  storySystemPrompt,
} from "@/lib/ai/prompt";
import {
  parsePetProfile,
  parseStoryDraft,
  type AiUsage,
  type StoryProvider,
} from "@/lib/ai/provider";
import { readEnv, requireEnv } from "@/lib/env";
import type { StoryRequest } from "@/types/story";
import { PERSONALITIES, SCENE_IDS } from "@/types/theme";

const PROVIDER_ID = "gemini";
/**
 * The cheapest model that writes well enough, with thinking turned down and
 * images read at low resolution (see `generate` below). The flat copy Lite
 * used to produce came from the prompt, not the model. Set `AI_MODEL` to a
 * Flash model to trade cost for polish; it keeps the same cost settings.
 */
const DEFAULT_MODEL = "gemini-flash-lite-latest";

/** Only these arrive from the browser's thumbnail renderer. */
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const DATA_URL = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/;

/**
 * Gemini structured-output schema — declared in code, not in AI Studio.
 * Exported so the Claude provider (`lib/ai/anthropic`) asks for exactly the
 * same shape, converted to JSON Schema, rather than keeping a second copy.
 *
 * The chapter's words, where it happened (`scene`, which picks the
 * chapter's ornaments), and the grouping of its photographs onto pages. No
 * tools, grounding, or playground-saved state is involved; production
 * behavior is whatever this file says.
 */
export const RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    angle: {
      type: Type.STRING,
      description:
        "Two to five words naming what this stretch was about, chosen first and different from every angle the request lists for the other chapters: snow, a party, car rides, another animal arriving. People coming and going is one chapter's angle at most.",
    },
    title: {
      type: Type.STRING,
      description:
        "A short, warm chapter title, ideally 2 to 5 words, written for this period and never one quoted in the instructions.",
    },
    dateLabel: {
      type: Type.STRING,
      description:
        "The period's dates only, in the style the instructions give: a season or a month and a year, or a range of them. Never a place: the place is printed beside it.",
    },
    blurb: {
      type: Type.STRING,
      description:
        "A warm, cohesive 25 to 40 word introduction (two or three sentences) to this period of the pet's life, in your own words. Name a concrete thing only if it is clearly visible in the attached pictures; otherwise say plainly what the stretch was like. It does not start with the pet's name or with \"Between\", and never says the seasons turned. Never a list, never about the photographs, never a line quoted in the instructions.",
    },
    scene: {
      type: Type.STRING,
      format: "enum",
      enum: [...SCENE_IDS],
      description:
        "Where this chapter mostly happened, judged from the attached pictures: water or sand by the sea is beach, a lakeshore or river is lake; trees and trails are forest; peaks are mountains and snowy slopes are snow; streets and buildings are city; lawns and benches are park; fields and farms are countryside; flowerbeds are garden; indoors, the sofa or a yard is home; sand and cactus is desert; anything else, or no clear majority, is mixed.",
    },
    pages: {
      type: Type.ARRAY,
      description:
        "The chapter's pages, in order. Photographs share a page only when they belong together; one to four a page; every photograph exactly once.",
      items: {
        type: Type.OBJECT,
        properties: {
          photos: {
            type: Type.ARRAY,
            description: "The numbers of the photographs on this page, in order.",
            items: { type: Type.INTEGER },
          },
          // Written before the caption, and never printed: it makes the
          // writer look at the pictures labelled with this page's numbers
          // first. Without it both models drifted on pages of two, writing
          // the note about the next page's photograph and every caption after
          // it one page late (Claude for whole chapters).
          seen: {
            type: Type.ARRAY,
            description:
              "One entry per number in photos, in the same order: three to eight plain words on what the picture labelled with that number shows, read off that picture itself (\"cat asleep in a sock drawer\"). For a photograph that is not attached, an empty string. Never printed; it is what the caption and note are then written from.",
            items: { type: Type.STRING },
          },
          caption: {
            type: Type.STRING,
            description:
              "Three to twelve words about this page, in the chapter's voice. On a page whose photographs are attached, a warm, true line about what the animal is doing in them, only what is visible on this page, never a detail from another page. On a page with none attached, only what its dates, season and place support. On a page of two, about the first photograph or the pair. Different from every other caption in the book, and never a line quoted in the instructions. An empty string when there is nothing true and particular to say: the page then prints its date. No full stop needed.",
          },
          note: {
            type: Type.STRING,
            description:
              "Only on a page of exactly two photographs: one or two short sentences (at most 30 words) about what the second photograph plainly shows, under the same rules as the caption and not the caption again. An empty string on every other page, and when the second photograph is not attached or shows nothing you can describe with confidence.",
          },
        },
        required: ["photos", "seen", "caption", "note"],
        propertyOrdering: ["photos", "seen", "caption", "note"],
      },
    },
    otherAnimal: {
      type: Type.BOOLEAN,
      description:
        "True when another animal is plainly with the pet in at least two of the attached pictures. When it is true, the introduction says so.",
    },
    opener: {
      type: Type.INTEGER,
      description:
        "The number of the page photograph that would open the chapter best: the pet large, sharp and plainly the subject. 0 when the opening photograph already is.",
    },
    closingLine: {
      type: Type.STRING,
      description:
        "Only when the request says this is the book's last chapter: 3 to 10 words for the closing page, about this animal, in the tense the request gives. Otherwise an empty string.",
    },
  },
  // The scene is asked for after the words, so it is judged from the same
  // look at the pictures the introduction was written from, and before the
  // pages, whose many captions would otherwise be the last thing the model
  // read before deciding.
  // The angle and whether another animal is there come first: decided before
  // a word of the introduction, so the introduction is written to them.
  required: ["angle", "otherAnimal", "title", "dateLabel", "blurb", "scene", "opener", "pages"],
  propertyOrdering: [
    "angle",
    "otherAnimal",
    "title",
    "dateLabel",
    "blurb",
    "scene",
    "opener",
    "pages",
    "closingLine",
  ],
};

const HEX_DESCRIPTION = "Hex color like #a33b2f.";

const PALETTE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING, description: "2 to 5 evocative words." },
    reason: {
      type: Type.STRING,
      description: "One sentence naming what on the pet it echoes.",
    },
    paper: { type: Type.STRING, description: `Very light page color. ${HEX_DESCRIPTION}` },
    ink: { type: Type.STRING, description: `Very dark body-text color. ${HEX_DESCRIPTION}` },
    accent: { type: Type.STRING, description: `Rich, readable heading color. ${HEX_DESCRIPTION}` },
    tape: {
      type: Type.ARRAY,
      items: { type: Type.STRING, description: HEX_DESCRIPTION },
      description: "Four washi-tape colors.",
    },
    scraps: {
      type: Type.ARRAY,
      items: { type: Type.STRING, description: HEX_DESCRIPTION },
      description: "Three pale paper-scrap colors.",
    },
    doodle: { type: Type.STRING, description: `Doodle line color. ${HEX_DESCRIPTION}` },
  },
  required: ["name", "reason", "paper", "ink", "accent", "tape", "scraps", "doodle"],
  propertyOrdering: ["name", "reason", "paper", "ink", "accent", "tape", "scraps", "doodle"],
};

export const PROFILE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    appearance: { type: Type.STRING, description: "One sentence, at most 25 words." },
    accessories: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          item: { type: Type.STRING },
          color: { type: Type.STRING },
        },
        required: ["item", "color"],
      },
    },
    motifs: { type: Type.ARRAY, items: { type: Type.STRING } },
    palettes: { type: Type.ARRAY, items: PALETTE_SCHEMA, description: "Exactly three." },
    vibe: {
      type: Type.OBJECT,
      description:
        "How the pet comes across in these photographs, read only from what is visible in them.",
      properties: {
        personality: { type: Type.STRING, format: "enum", enum: [...PERSONALITIES] },
        energy: { type: Type.STRING, format: "enum", enum: ["calm", "lively"] },
        suggestedTheme: {
          type: Type.STRING,
          format: "enum",
          // Every scrapbook theme the book has (`lib/ai/themes`), so one
          // added later is offered too; not the plain looks or the memorial one.
          enum: [...SUGGESTED_THEMES],
        },
      },
      required: ["personality", "energy", "suggestedTheme"],
      propertyOrdering: ["personality", "energy", "suggestedTheme"],
    },
    coverPhoto: {
      type: Type.INTEGER,
      description:
        "The number of the photograph, as labelled and counting from 1, that makes the best book cover: the pet clearly visible, facing the camera, sharp. 0 if none of them does.",
    },
  },
  // `coverPhoto` is required so the model has to decide, and 0 is how it
  // says none: an optional field is one a model learns to leave out.
  required: ["appearance", "accessories", "motifs", "palettes", "vibe", "coverPhoto"],
  propertyOrdering: ["appearance", "accessories", "motifs", "palettes", "vibe", "coverPhoto"],
};

/**
 * Chapter copy from Google Gemini via `@google/genai`.
 *
 * Every generation setting lives here so a Google AI Studio playground cannot
 * silently change production. `GEMINI_API_KEY` is server-only — never a
 * `NEXT_PUBLIC_` variable — and never reaches the browser.
 */
export function createGeminiProvider(): StoryProvider {
  // Server-side only. Do not rename to NEXT_PUBLIC_GEMINI_API_KEY.
  const [apiKey] = requireEnv("GEMINI_API_KEY");
  const model = readEnv("AI_MODEL") ?? DEFAULT_MODEL;
  const client = new GoogleGenAI({ apiKey });

  /**
   * One call, configured for cost. Two settings do most of the work:
   *
   * - Minimal thinking. A Flash model thinks by default and bills it as
   *   output — around 8k of the 9k output tokens a book used to cost, for
   *   copy that is 150 tokens long.
   * - Low media resolution. Gemini bills an image by this setting, not by
   *   its pixels: ~280 tokens at LOW against ~1,100 by default.
   *
   * A model that rejects the thinking setting is asked again without it
   * rather than failing the chapter.
   */
  const generate = async (args: {
    kind: AiUsage["kind"];
    prompt: string;
    thumbnails: string[];
    systemInstruction: string;
    responseSchema: Schema;
    temperature: number;
    maxOutputTokens: number;
    /**
     * Put "Photograph N:" in front of each picture, counting from 1, so an
     * answer that names one by number can be trusted to mean the one it
     * says. A model left to count bare images miscounts, and the profile's
     * cover pick is a number that ends up choosing somebody's cover.
     */
    labelImages?: boolean;
    /**
     * A label for each thumbnail, by its position in `thumbnails`, put in
     * front of it. Wins over `labelImages`. The chapter call names each
     * picture by the photograph number the page plan uses, so a caption is
     * written about the page the picture is really on.
     */
    imageLabels?: readonly string[];
    signal?: AbortSignal;
    onUsage?: (usage: AiUsage) => void;
  }): Promise<{ text: string; kept: number[] }> => {
    const { parts: images, kept } = imageParts(args.thumbnails);
    const imageContent = args.imageLabels
      ? images.flatMap((image, index) => {
          // Labelled by where the thumbnail was in the request, not by where
          // it is now: one refused on the way out must not shift the rest.
          const label = args.imageLabels?.[kept[index]!];
          return label ? [{ text: label }, image] : [image];
        })
      : args.labelImages
        ? images.flatMap((image, index) => [{ text: `Photograph ${index + 1}:` }, image])
        : images;
    const request = (withThinking: boolean) =>
      client.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: args.prompt }, ...imageContent] }],
        config: {
          // The rules travel with every request — not AI Studio state.
          systemInstruction: args.systemInstruction,
          responseMimeType: "application/json",
          responseSchema: args.responseSchema,
          temperature: args.temperature,
          maxOutputTokens: args.maxOutputTokens,
          mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW,
          ...(withThinking
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }
            : {}),
          // Tools are intentionally unset, which keeps this call free of
          // Google Search, Maps, code execution, and URL context.
          abortSignal: args.signal,
        },
      });

    let response;
    try {
      response = await request(true);
    } catch (error) {
      if (!rejectedThinking(error) || args.signal?.aborted) throw error;
      response = await request(false);
    }

    const usage = response.usageMetadata;
    args.onUsage?.({
      kind: args.kind,
      model,
      inputTokens: usage?.promptTokenCount ?? 0,
      outputTokens: usage?.candidatesTokenCount ?? 0,
      thinkingTokens: usage?.thoughtsTokenCount ?? 0,
      images: images.length,
    });

    const text = response.text;
    if (!text) {
      throw new Error(`Gemini returned no ${args.kind} text. It may have declined this request.`);
    }
    return { text, kept };
  };

  return {
    id: PROVIDER_ID,
    model,

    async generateStory(chapter, signal, options) {
      const write = async (): Promise<ReturnType<typeof parseStoryDraft>> =>
        parseStoryDraft(
          (await generate({
            kind: "chapter",
            prompt: buildStoryPrompt(chapter, {
              rejected: options?.rejected,
              guessedSex: options?.guessedSex,
              wroteAnEnding: options?.wroteAnEnding,
              stale: options?.stale,
              missedOtherAnimal: options?.missedOtherAnimal,
              tooLong: options?.tooLong,
              flatTitle: options?.flatTitle,
            }),
            thumbnails: chapter.thumbnails,
            imageLabels: storyImageLabels(chapter),
            systemInstruction: storySystemPrompt({ stillHere: chapter.stillHere }),
            responseSchema: RESPONSE_SCHEMA,
            // Higher than a factual task wants: the same album should not
            // produce the same sentence shapes chapter after chapter.
            temperature: 0.9,
            // Copy is ~150 tokens, the pages with a line each a few hundred
            // more, and a page of two now gets a sentence for its second
            // photograph too. Measured at 200–400 tokens for a whole chapter
            // before the notes; the cap leaves room for the notes, a closing
            // line and a little thinking on top.
            maxOutputTokens: 3000,
            signal,
            onUsage: options?.onUsage,
          })).text,
          PROVIDER_ID,
        );

      const draft = await write();
      // One more try if it still writes a caption about the photographs; if
      // the second is no better, the first is kept rather than failing.
      // Not when this call is itself a second attempt (`lib/story/guard`):
      // one chapter is never worth more than three requests.
      if (!soundsLikeACaption(draft.blurb) || signal?.aborted || options?.isRetry) return draft;
      const second = await write().catch(() => draft);
      return soundsLikeACaption(second.blurb) ? draft : second;
    },

    async generateProfile(request, signal, options) {
      const { text, kept } = await generate({
        kind: "profile",
        prompt: buildProfilePrompt(request),
        thumbnails: request.thumbnails,
        systemInstruction: PROFILE_SYSTEM_PROMPT,
        responseSchema: PROFILE_SCHEMA,
        temperature: 0.6,
        maxOutputTokens: 1500,
        labelImages: true,
        signal,
        onUsage: options?.onUsage,
      });
      const profile = parsePetProfile(text, PROVIDER_ID, { imageCount: kept.length });
      if (profile.coverIndex === undefined) return profile;
      // The model counted the pictures it was shown; the browser counts the
      // ones it sent. They differ only when a thumbnail was refused on the
      // way out (`imageParts`), and then the pick is put back in the
      // browser's numbering, which is the one that maps to a photo id.
      return { ...profile, coverIndex: kept[profile.coverIndex]! };
    },
  };
}

/**
 * The label in front of each picture in a chapter call: the opening
 * photograph, then each attached photograph by the number the page plan uses.
 * Without the numbers a model shown several pictures counts them itself, and
 * a line about the third picture lands on the page holding the fourth.
 */
export function storyImageLabels(chapter: StoryRequest): string[] {
  const numbers = picturedNumbers(chapter);
  return chapter.thumbnails.map((_, index) =>
    index === 0 ? "Opening photograph:" : numbers[index - 1] ? `Photograph ${numbers[index - 1]}:` : "",
  );
}

/** A 400 about the thinking config: this model does not take that setting. */
function rejectedThinking(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /thinking/i.test(message) && /400|invalid|not supported|unsupported/i.test(message);
}

/**
 * Converts the browser's data URLs into inline image parts.
 *
 * Anything that is not a recognised base64 image is dropped rather than
 * forwarded, so only picture bytes ever leave for the model. `kept` holds the
 * position in `thumbnails` of each part that was kept, so an answer about the
 * Nth picture the model saw can be traced back to the thumbnail it was.
 */
function imageParts(thumbnails: string[]): { parts: Part[]; kept: number[] } {
  const parts: Part[] = [];
  const kept: number[] = [];
  thumbnails.forEach((thumbnail, index) => {
    const match = DATA_URL.exec(thumbnail.trim());
    if (!match) return;

    const [, mimeType, data] = match;
    if (!ALLOWED_IMAGE_TYPES.includes(mimeType as never)) return;

    parts.push({ inlineData: { mimeType, data } });
    kept.push(index);
  });
  return { parts, kept };
}
