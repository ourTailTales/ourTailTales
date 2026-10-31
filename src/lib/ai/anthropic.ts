import Anthropic from "@anthropic-ai/sdk";
import type { Schema } from "@google/genai";

import { PROFILE_SCHEMA, RESPONSE_SCHEMA, storyImageLabels } from "@/lib/ai/gemini";
import { PROFILE_SYSTEM_PROMPT, buildProfilePrompt } from "@/lib/ai/profile-prompt";
import { buildStoryPrompt, soundsLikeACaption, storySystemPrompt } from "@/lib/ai/prompt";
import {
  parsePetProfile,
  parseStoryDraft,
  type AiUsage,
  type StoryProvider,
} from "@/lib/ai/provider";
import { readEnv, requireEnv } from "@/lib/env";

const PROVIDER_ID = "anthropic";
/**
 * The cheapest Claude model, with thinking off and effort low (see `generate`
 * below), as the counterpart of Gemini Flash-Lite. Set `ANTHROPIC_MODEL` to a
 * Sonnet model to trade cost for polish; it keeps the same cost settings.
 */
const DEFAULT_MODEL = "claude-haiku-5-5";

/** Only these arrive from the browser's thumbnail renderer. */
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type ImageType = (typeof ALLOWED_IMAGE_TYPES)[number];
const DATA_URL = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/;

type JsonSchema = { [key: string]: unknown };

/**
 * The Gemini response schema as the JSON Schema Claude's structured outputs
 * take. One definition of the shape (`lib/ai/gemini`), two dialects.
 *
 * - Types are lowercased (`OBJECT` → `object`).
 * - Gemini's `format: "enum"` is dropped: `enum` alone says it.
 * - `propertyOrdering` becomes the order of `properties`, which is the order
 *   Claude writes them in (required ones first), so the angle and the other
 *   animal are still decided before a word of the introduction.
 * - Every object is closed with `additionalProperties: false`, which Claude
 *   requires.
 */
export function toJsonSchema(schema: Schema): JsonSchema {
  const out: JsonSchema = {};
  if (schema.type) out.type = String(schema.type).toLowerCase();
  if (schema.description) out.description = schema.description;
  if (schema.enum) out.enum = [...schema.enum];
  if (schema.items) out.items = toJsonSchema(schema.items);
  if (schema.properties) {
    const properties = schema.properties;
    const order = (schema.propertyOrdering ?? []).filter((key) => key in properties);
    const keys = [...order, ...Object.keys(properties).filter((key) => !order.includes(key))];
    out.properties = Object.fromEntries(keys.map((key) => [key, toJsonSchema(properties[key]!)]));
    out.required = [...(schema.required ?? [])];
    out.additionalProperties = false;
  }
  return out;
}

/**
 * Chapter copy from Anthropic's Claude via `@anthropic-ai/sdk`.
 *
 * Same prompts, same image labels, same response shape and the same parsing
 * as the Gemini provider, so a book written partly by each reads as one.
 * `ANTHROPIC_API_KEY` is server-only — never a `NEXT_PUBLIC_` variable.
 */
export function createAnthropicProvider(): StoryProvider {
  // Server-side only. Do not rename to NEXT_PUBLIC_ANTHROPIC_API_KEY.
  const [apiKey] = requireEnv("ANTHROPIC_API_KEY");
  const model = readEnv("ANTHROPIC_MODEL") ?? DEFAULT_MODEL;
  // A personal key (sk-ant-usr-…) is not tied to a workspace, so every
  // request has to name the one it runs in. Workspace-scoped keys ignore it.
  const workspaceId = readEnv("ANTHROPIC_WORKSPACE_ID");
  // The route has 60 seconds, and when this is the fallback some of them are
  // already spent on the provider that failed: one quick retry, not three.
  const client = new Anthropic({
    apiKey,
    maxRetries: 1,
    timeout: 45_000,
    ...(workspaceId ? { defaultHeaders: { "anthropic-workspace-id": workspaceId } } : {}),
  });

  /**
   * One call, configured for cost. Thinking is turned off and effort is
   * low: Haiku thinks by default and bills it as output, for copy that is a
   * few hundred tokens long. Temperature is not sent: Haiku 5.5 refuses it. A model that rejects either setting is asked
   * again with the model's own defaults rather than failing the chapter.
   */
  const generate = async (args: {
    kind: AiUsage["kind"];
    prompt: string;
    thumbnails: string[];
    systemInstruction: string;
    responseSchema: Schema;
    maxOutputTokens: number;
    /** See the Gemini provider: "Photograph N:" in front of each picture. */
    labelImages?: boolean;
    /** See the Gemini provider: a label per thumbnail, by its position. */
    imageLabels?: readonly string[];
    signal?: AbortSignal;
    onUsage?: (usage: AiUsage) => void;
  }): Promise<{ text: string; kept: number[] }> => {
    const { blocks: images, kept } = imageBlocks(args.thumbnails);
    const imageContent: Anthropic.ContentBlockParam[] = args.imageLabels
      ? images.flatMap((image, index) => {
          // Labelled by where the thumbnail was in the request, not by where
          // it is now: one refused on the way out must not shift the rest.
          const label = args.imageLabels?.[kept[index]!];
          // Closed as well as opened. With the label in front only, Claude
          // read a "Photograph 1:" as belonging to the opening photograph
          // just above it, and wrote every caption one picture late.
          return label
            ? [
                { type: "text" as const, text: label },
                image,
                { type: "text" as const, text: `(That was the ${label.replace(/:$/, "").replace(/^Opening/, "opening").replace(/^Photograph/, "photograph")}.)` },
              ]
            : [image];
        })
      : args.labelImages
        ? images.flatMap((image, index) => [
            { type: "text" as const, text: `Photograph ${index + 1}:` },
            image,
            { type: "text" as const, text: `(That was photograph ${index + 1}.)` },
          ])
        : images;
    const schema = toJsonSchema(args.responseSchema);

    const request = (tuned: boolean) =>
      client.messages.create(
        {
          model,
          max_tokens: args.maxOutputTokens,
          // The rules travel with every request — no console-saved state.
          system: args.systemInstruction,
          messages: [
            { role: "user", content: [{ type: "text", text: args.prompt }, ...imageContent] },
          ],
          output_config: {
            format: { type: "json_schema", schema },
            ...(tuned ? { effort: "low" as const } : {}),
          },
          // No `temperature`: Haiku 5.5 refuses it ("deprecated for this
          // model"), and asking anyway would land every call on the retry
          // below, with thinking back on.
          ...(tuned ? { thinking: { type: "disabled" as const } } : {}),
          // Tools are intentionally unset: no web search, no code execution.
        },
        { signal: args.signal },
      );

    let response: Anthropic.Message;
    try {
      response = await request(true);
    } catch (error) {
      if (!rejectedSettings(error) || args.signal?.aborted) throw error;
      response = await request(false);
    }

    const usage = response.usage;
    const thinkingTokens = usage.output_tokens_details?.thinking_tokens ?? 0;
    args.onUsage?.({
      kind: args.kind,
      model,
      inputTokens:
        usage.input_tokens +
        (usage.cache_read_input_tokens ?? 0) +
        (usage.cache_creation_input_tokens ?? 0),
      // Reported apart from thinking, as Gemini reports them.
      outputTokens: Math.max(0, usage.output_tokens - thinkingTokens),
      thinkingTokens,
      images: images.length,
    });

    if (response.stop_reason === "refusal") {
      throw new Error(`Claude declined to write this ${args.kind}.`);
    }
    const text = response.content.find(
      (block): block is Anthropic.TextBlock => block.type === "text",
    )?.text;
    if (!text) {
      throw new Error(`Claude returned no ${args.kind} text. It may have declined this request.`);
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
            maxOutputTokens: 3000,
            signal,
            onUsage: options?.onUsage,
          })).text,
          PROVIDER_ID,
        );

      const draft = await write();
      // As in the Gemini provider: one more try if the introduction reads
      // like a caption, never on a call that is already a second attempt.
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
        maxOutputTokens: 1500,
        labelImages: true,
        signal,
        onUsage: options?.onUsage,
      });
      const profile = parsePetProfile(text, PROVIDER_ID, { imageCount: kept.length });
      if (profile.coverIndex === undefined) return profile;
      // Back into the browser's numbering (see the Gemini provider).
      return { ...profile, coverIndex: kept[profile.coverIndex]! };
    },
  };
}

/** A 400 about thinking, effort or temperature: this model does not take that setting. */
function rejectedSettings(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  const message = error instanceof Error ? error.message : String(error);
  return (
    (status === 400 || /400|invalid/i.test(message)) &&
    /thinking|effort|temperature/i.test(message)
  );
}

/**
 * The browser's data URLs as Claude image blocks. Anything that is not a
 * recognised base64 image is dropped, so only picture bytes leave for the
 * model; `kept` maps each block back to its thumbnail.
 */
function imageBlocks(thumbnails: string[]): {
  blocks: Anthropic.ImageBlockParam[];
  kept: number[];
} {
  const blocks: Anthropic.ImageBlockParam[] = [];
  const kept: number[] = [];
  thumbnails.forEach((thumbnail, index) => {
    const match = DATA_URL.exec(thumbnail.trim());
    if (!match) return;

    const [, mimeType, data] = match;
    if (!ALLOWED_IMAGE_TYPES.includes(mimeType as ImageType)) return;

    blocks.push({
      type: "image",
      source: { type: "base64", media_type: mimeType as ImageType, data: data! },
    });
    kept.push(index);
  });
  return { blocks, kept };
}
