import {
  GoogleGenAI,
  MediaResolution,
  ThinkingLevel,
  Type,
  type Part,
  type Schema,
} from "@google/genai";

import { PROFILE_SYSTEM_PROMPT, buildProfilePrompt } from "@/lib/ai/profile-prompt";
import { buildStoryPrompt, soundsLikeACaption, storySystemPrompt } from "@/lib/ai/prompt";
import {
  parsePetProfile,
  parseStoryDraft,
  type AiUsage,
  type StoryProvider,
} from "@/lib/ai/provider";
import { readEnv, requireEnv } from "@/lib/env";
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
 *
 * The chapter's words, where it happened (`scene`, which picks the
 * chapter's ornaments), and the grouping of its photographs onto pages. No
 * tools, grounding, or playground-saved state is involved; production
 * behavior is whatever this file says.
 */
const RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description:
        "A short, warm chapter title, ideally 2 to 5 words, written for this period and never one quoted in the instructions.",
    },
    dateLabel: {
      type: Type.STRING,
      description:
        "A concise human-readable date and optional general location label. Do not include exact addresses.",
    },
    blurb: {
      type: Type.STRING,
      description:
        "A warm, cohesive 25 to 40 word introduction (two or three sentences) to this period of the pet's life, in your own words. Name a concrete thing only if it is clearly visible in the attached pictures; otherwise write about the season and the time passing. Never a list, never about the photographs, never a line quoted in the instructions.",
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
          caption: {
            type: Type.STRING,
            description:
              "Three to twelve words about this page, in the chapter's voice. On a page holding one of the attached photographs, a warm line about the animal in it. On every other page, only what the dates, the season, the place and the chapter's own story support — never a new detail about a picture you were not shown. Different from every other caption in the book, and never a line quoted in the instructions. An empty string when there is nothing true and particular to say: the page then prints its date. No full stop needed.",
          },
        },
        required: ["photos", "caption"],
        propertyOrdering: ["photos", "caption"],
      },
    },
  },
  // The scene is asked for after the words, so it is judged from the same
  // look at the pictures the introduction was written from, and before the
  // pages, whose many captions would otherwise be the last thing the model
  // read before deciding.
  required: ["title", "dateLabel", "blurb", "scene", "pages"],
  propertyOrdering: ["title", "dateLabel", "blurb", "scene", "pages"],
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

const PROFILE_SCHEMA: Schema = {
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
          // Not the two plain looks: those are the owner's to choose.
          enum: ["garden", "seaside", "woodland"],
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
    signal?: AbortSignal;
    onUsage?: (usage: AiUsage) => void;
  }): Promise<{ text: string; kept: number[] }> => {
    const { parts: images, kept } = imageParts(args.thumbnails);
    const imageContent = args.labelImages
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
            }),
            thumbnails: chapter.thumbnails,
            systemInstruction: storySystemPrompt({ stillHere: chapter.stillHere }),
            responseSchema: RESPONSE_SCHEMA,
            // Higher than a factual task wants: the same album should not
            // produce the same sentence shapes chapter after chapter.
            temperature: 0.9,
            // Copy is ~150 tokens, and the pages with a line each a few
            // hundred more; the cap leaves room for a little thinking on top.
            maxOutputTokens: 1600,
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
