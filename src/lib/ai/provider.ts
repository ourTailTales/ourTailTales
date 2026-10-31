import { z } from "zod";

import { mentionsTheCamera } from "@/lib/ai/prompt";
import { SUGGESTED_THEMES } from "@/lib/ai/themes";
import { MissingEnvError, readEnv } from "@/lib/env";
import type {
  PetProfile,
  ProfileRequest,
  StoryDraft,
  StoryRequest,
} from "@/types/story";
import {
  PERSONALITIES,
  SCENE_IDS,
  type PetVibe,
  type SceneId,
  type ThemeId,
} from "@/types/theme";

/**
 * The seam between ourTailTales and whichever model writes the chapters.
 *
 * Gemini (`lib/ai/gemini`) and Claude (`lib/ai/anthropic`) are registered
 * below, and either can stand behind the other (`withFallback`). Adding
 * another later means writing one module that returns a `StoryProvider`
 * and registering it below. Nothing in the UI, the funnel, or the route handler
 * changes, because none of them know which provider is in use.
 */
export type StoryProvider = {
  /** Provider id, used in logs and in "not configured" messages. */
  readonly id: string;
  /** Resolved model name, so responses can be attributed. */
  readonly model: string;
  generateStory(
    chapter: StoryRequest,
    signal?: AbortSignal,
    options?: GenerateOptions,
  ): Promise<StoryDraft>;
  /** One look at the pet: appearance, what they wear, and book palettes. */
  generateProfile(
    request: ProfileRequest,
    signal?: AbortSignal,
    options?: GenerateOptions,
  ): Promise<PetProfile>;
};

/** What one model call cost, so spend per book can be measured. */
export type AiUsage = {
  kind: "chapter" | "profile";
  model: string;
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  images: number;
};

export type GenerateOptions = {
  /** Called once per model call, including a retry. */
  onUsage?: (usage: AiUsage) => void;
  /**
   * Wording from a draft that was refused after it was written
   * (`lib/story/guard`), to be named in the prompt for the second attempt.
   */
  rejected?: readonly string[];
  /**
   * The refused draft called the animal he or she when the owner had not
   * said which, so the second attempt is told so in as many words.
   */
  guessedSex?: boolean;
  /** The refused draft spoke of an ending in a book whose pet is alive or may be. */
  wroteAnEnding?: boolean;
  /** Worn phrases the refused draft leaned on, named for the second attempt. */
  stale?: readonly string[];
  /** The refused draft saw another animal in the pictures and did not say so. */
  missedOtherAnimal?: boolean;
  /** The refused draft's title or introduction was longer than a page holds whole. */
  tooLong?: boolean;
  /** The draft that was thrown away had a title made of a span of time or a stock stage of life. */
  flatTitle?: boolean;
  /**
   * This call is already a second attempt, so the provider should not spend
   * a retry of its own on top of it.
   */
  isRetry?: boolean;
};

/**
 * Server-side validation of every chapter draft, whatever provider produced it.
 * Structured output makes the shape likely; Zod makes it required.
 */
export const ChapterStorySchema = z.object({
  title: z.string().min(1),
  dateLabel: z.string(),
  blurb: z.string().min(1),
  /**
   * The pages: the grouping and the line written for each. Optional and
   * unchecked beyond its shape — the book reconciles it against the
   * chapter's own photographs before printing anything
   * (`lib/book/page-plan`), so a model that miscounts costs the chapter its
   * grouping, never a photograph.
   */
  pages: z
    .array(
      z.object({
        photos: z.array(z.number().int().nonnegative().max(500)).max(50),
        caption: z.string().max(300).optional(),
        note: z.string().max(600).optional(),
      }),
    )
    .max(50)
    .optional(),
  /** The closing page's line, asked for with the last chapter only. */
  closingLine: z.string().max(300).optional(),
  /**
   * What the chapter is about, whether another animal is in it, and which
   * photograph should open it. Read as anything and kept only when they are
   * what was asked for: none of them is worth losing the chapter's words.
   */
  angle: z.unknown().optional(),
  otherAnimal: z.unknown().optional(),
  opener: z.unknown().optional(),
  /**
   * Where the chapter mostly happened. Read as anything here and checked
   * against `SCENE_IDS` afterwards (`sceneFrom`), so a model that answers
   * "Beach" or "seaside" costs the chapter its scene, never its words: the
   * book works the scene out from the place names when there is none.
   */
  scene: z.unknown().optional(),
});

/**
 * One of the scenes the designs know, or undefined.
 *
 * Forgiving about case and stray spaces, because that is a model being
 * sloppy rather than wrong; strict about the word itself, because a scene
 * the designs have no ornaments for is worse than none.
 */
export function sceneFrom(value: unknown): SceneId | undefined {
  if (typeof value !== "string") return undefined;
  const scene = value.trim().toLowerCase();
  return (SCENE_IDS as readonly string[]).includes(scene) ? (scene as SceneId) : undefined;
}

/**
 * Validates a model's JSON before it reaches the book.
 *
 * Structured output makes the shape very likely but not guaranteed, and this
 * text gets printed, so it is checked rather than trusted.
 */
export function parseStoryDraft(raw: string, providerId: string): StoryDraft {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error(`The ${providerId} model did not return usable JSON.`);
  }

  const parsed = ChapterStorySchema.safeParse(json);
  if (!parsed.success) {
    throw new Error(
      `The ${providerId} model returned an unexpected story shape.`,
    );
  }

  // A line about the photograph rather than about the animal in it — "Right up
  // close to the lens" — is dropped here, and the page keeps the month its
  // photographs were taken instead. The blurb gets another attempt because a
  // paragraph is worth one; a single line is not.
  // A page's note is held to the same rule, and so is the closing line. Empty
  // strings — which is how a model says "nothing here" in a required field —
  // are dropped too, so an absent line is always absent rather than "".
  const pages = parsed.data.pages?.map((page) => {
    const caption = keptLine(page.caption);
    const note = keptLine(page.note);
    return {
      photos: page.photos,
      ...(caption ? { caption } : {}),
      ...(note ? { note } : {}),
    };
  });
  const closingLine = keptLine(parsed.data.closingLine);

  const {
    scene: rawScene,
    closingLine: _closing,
    angle: rawAngle,
    otherAnimal: rawOther,
    opener: rawOpener,
    ...rest
  } = parsed.data;
  void _closing;
  const scene = sceneFrom(rawScene);
  const angle = typeof rawAngle === "string" ? rawAngle.trim().slice(0, 80) : "";
  const opener = typeof rawOpener === "number" && Number.isInteger(rawOpener) && rawOpener > 0 ? rawOpener : undefined;
  return {
    ...rest,
    ...(pages ? { pages } : {}),
    ...(scene ? { scene } : {}),
    ...(closingLine ? { closingLine } : {}),
    ...(angle ? { angle } : {}),
    ...(typeof rawOther === "boolean" ? { otherAnimal: rawOther } : {}),
    ...(opener ? { opener } : {}),
  };
}

/** A written line, trimmed, or nothing when it is empty or about the camera. */
function keptLine(line: string | undefined): string | undefined {
  const text = line?.trim();
  if (!text || mentionsTheCamera(text)) return undefined;
  return text;
}

const HEX = z.string().regex(/^#?[0-9a-fA-F]{6}$/).transform((value) =>
  value.startsWith("#") ? value.toLowerCase() : `#${value.toLowerCase()}`,
);

const PaletteSchema = z.object({
  name: z.string().min(1).max(60),
  reason: z.string().max(200).default(""),
  paper: HEX,
  ink: HEX,
  accent: HEX,
  tape: z.array(HEX).min(1).max(6),
  scraps: z.array(HEX).min(1).max(6),
  doodle: HEX,
});

/**
 * The profile, validated. Palettes that fail are dropped rather than failing
 * the whole profile: one good palette and the pet's description are still
 * worth having, and the book falls back to its classic colors without any.
 *
 * The vibe and the cover pick are treated the same way. Both are new, both
 * only decorate a book that is already complete without them, and an older
 * model or a sloppy answer must never cost the customer the description and
 * colors that came back beside them — so they are read as anything here and
 * checked on their own (`vibeFrom`, `coverIndexFrom`).
 */
export const PetProfileSchema = z.object({
  appearance: z.string().max(300).default(""),
  accessories: z
    .array(z.object({ item: z.string().max(60), color: z.string().max(60) }))
    .max(8)
    .default([]),
  motifs: z.array(z.string().max(80)).max(8).default([]),
  palettes: z.array(z.unknown()).max(5).default([]),
  vibe: z.unknown().optional(),
  /**
   * The model's pick for the cover, counting from 1 as the photographs are
   * labelled in the request. Converted to the 0-based `coverIndex` the rest
   * of the app reads; 0, null or a number past the last photograph means
   * there was no good one.
   */
  coverPhoto: z.unknown().optional(),
});

/**
 * The themes the model may suggest, derived from `THEME_IDS` (`lib/ai/themes`).
 * A model that names any other — a plain look, the memorial look, or a theme
 * that does not exist — is treated as having suggested nothing.
 */
export { SUGGESTED_THEMES };

const lowerWord = z
  .string()
  .transform((value) => value.trim().toLowerCase());

const VibeSchema = z.object({
  personality: lowerWord.pipe(z.enum(PERSONALITIES as [string, ...string[]])),
  energy: lowerWord.pipe(z.enum(["calm", "lively"])),
  suggestedTheme: z.unknown().optional(),
});

/**
 * The model's read of the pet, or undefined.
 *
 * Personality and energy are the vibe — without either there is nothing for
 * the designs to go on, so the whole vibe goes. A theme outside the three the
 * model may suggest goes on its own and the rest is kept: the book picks a
 * theme from the chapters' scenes when the model gave none.
 */
export function vibeFrom(value: unknown): PetVibe | undefined {
  const parsed = VibeSchema.safeParse(value);
  if (!parsed.success) return undefined;
  const theme =
    typeof parsed.data.suggestedTheme === "string"
      ? parsed.data.suggestedTheme.trim().toLowerCase()
      : undefined;
  return {
    personality: parsed.data.personality as PetVibe["personality"],
    energy: parsed.data.energy as PetVibe["energy"],
    ...(theme && (SUGGESTED_THEMES as readonly string[]).includes(theme)
      ? { suggestedTheme: theme as ThemeId }
      : {}),
  };
}

/**
 * The model's 1-based cover pick as a 0-based index into the photographs it
 * was shown, or undefined when it picked none or picked one it was not shown.
 *
 * `imageCount` is how many photographs actually reached the model. Without
 * it nothing can be checked, and an index that might name a photograph that
 * was never sent would put the wrong picture on somebody's cover — so no
 * count, no cover.
 */
export function coverIndexFrom(value: unknown, imageCount: number | undefined): number | undefined {
  if (imageCount === undefined || imageCount < 1) return undefined;
  const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof number !== "number" || !Number.isInteger(number)) return undefined;
  if (number < 1 || number > imageCount) return undefined;
  return number - 1;
}

export type ParseProfileOptions = {
  /** How many photographs the model was shown, to check its cover pick against. */
  imageCount?: number;
};

export function parsePetProfile(
  raw: string,
  providerId: string,
  options: ParseProfileOptions = {},
): PetProfile {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error(`The ${providerId} model did not return usable JSON.`);
  }
  const parsed = PetProfileSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error(`The ${providerId} model returned an unexpected profile shape.`);
  }
  const vibe = vibeFrom(parsed.data.vibe);
  const coverIndex = coverIndexFrom(parsed.data.coverPhoto, options.imageCount);
  return {
    appearance: parsed.data.appearance.trim(),
    accessories: parsed.data.accessories.slice(0, 5),
    motifs: parsed.data.motifs.slice(0, 4),
    palettes: parsed.data.palettes.flatMap((palette) => {
      const result = PaletteSchema.safeParse(palette);
      return result.success ? [result.data] : [];
    }).slice(0, 3),
    ...(vibe ? { vibe } : {}),
    ...(coverIndex !== undefined ? { coverIndex } : {}),
  };
}

/* -------------------------------- registry -------------------------------- */

const DEFAULT_PROVIDER = "gemini";

type ProviderFactory = () => Promise<StoryProvider>;

const PROVIDERS: Record<string, ProviderFactory> = {
  gemini: async () => (await import("@/lib/ai/gemini")).createGeminiProvider(),
  anthropic: async () => (await import("@/lib/ai/anthropic")).createAnthropicProvider(),
};

/**
 * Which provider stands in when the first one is out of credit, out of quota
 * or down, and the key that has to be set for it to be used without being
 * named. `AI_FALLBACK_PROVIDER` names one explicitly; `none` turns it off.
 */
const DEFAULT_FALLBACK: Record<string, { id: string; key: string }> = {
  gemini: { id: "anthropic", key: "ANTHROPIC_API_KEY" },
  anthropic: { id: "gemini", key: "GEMINI_API_KEY" },
};

function fallbackProviderId(primary: string): string | undefined {
  const named = readEnv("AI_FALLBACK_PROVIDER")?.toLowerCase();
  if (named === "none" || named === "off") return undefined;
  if (named) {
    if (!PROVIDERS[named]) {
      throw new Error(
        `AI_FALLBACK_PROVIDER is set to "${named}", which ourTailTales does not support. Supported providers: ${Object.keys(PROVIDERS).join(", ")}.`,
      );
    }
    return named === primary ? undefined : named;
  }
  const fallback = DEFAULT_FALLBACK[primary];
  return fallback && readEnv(fallback.key) ? fallback.id : undefined;
}

/**
 * Picks the provider named by `AI_PROVIDER`, defaulting to Gemini, with the
 * other provider behind it when its key is set (`withFallback`).
 *
 * Factories are imported lazily so an unused provider's SDK never loads. A
 * primary whose key is missing is skipped for the fallback outright.
 */
export async function resolveStoryProvider(): Promise<StoryProvider> {
  const requested = (readEnv("AI_PROVIDER") ?? DEFAULT_PROVIDER).toLowerCase();
  const factory = PROVIDERS[requested];

  if (!factory) {
    throw new Error(
      `AI_PROVIDER is set to "${requested}", which ourTailTales does not support. Supported providers: ${Object.keys(PROVIDERS).join(", ")}.`,
    );
  }

  const backupId = fallbackProviderId(requested);
  if (!backupId) return factory();
  const loadBackup = PROVIDERS[backupId]!;

  let primary: StoryProvider;
  try {
    primary = await factory();
  } catch (error) {
    if (error instanceof MissingEnvError) return loadBackup();
    throw error;
  }
  return withFallback(primary, loadBackup);
}

/* -------------------------------- fallback -------------------------------- */

/**
 * Why a failed call is worth handing to the other provider, or null when it
 * is not.
 *
 * - `quota`: out of credit, out of quota, or rate limited (a 429, Gemini's
 *   RESOURCE_EXHAUSTED, a billing or credit-balance error). The provider
 *   stays unusable for a while, so later calls skip it (`FALLBACK_COOLDOWN_MS`).
 * - `unavailable`: overloaded or down (503, 529). Only this call moves over.
 *
 * Anything else — a bad request, an answer that would not parse, a refusal —
 * is a problem the other provider would not fix, and is not hidden.
 */
export function fallbackReason(error: unknown): "quota" | "unavailable" | null {
  if (!error || (error instanceof Error && error.name === "AbortError")) return null;
  const status = (error as { status?: unknown }).status;
  const message = error instanceof Error ? error.message : String(error);
  if (status === 429 || /RESOURCE_EXHAUSTED|exceeded your current quota|rate.?limit/i.test(message)) {
    return "quota";
  }
  if (
    (status === 400 || status === 402 || status === 403 || status === undefined) &&
    /billing|credit balance|prepa(id|y)|insufficient (funds|credit|quota)/i.test(message)
  ) {
    return "quota";
  }
  if (status === 503 || status === 529 || /\bUNAVAILABLE\b|overloaded/i.test(message)) {
    return "unavailable";
  }
  return null;
}

/** How long a provider that ran out of credit or quota is skipped. */
export const FALLBACK_COOLDOWN_MS = 10 * 60 * 1000;

/** Shared by every request on this server instance, so one discovery serves all. */
export type FallbackState = { primaryDownUntil: number };
const SHARED_FALLBACK_STATE: FallbackState = { primaryDownUntil: 0 };

/**
 * The primary provider with a second one behind it.
 *
 * A call that fails for a reason in `fallbackReason` is made again, whole, on
 * the backup, so the customer sees a chapter rather than an error. After an
 * out-of-credit or out-of-quota failure the primary is skipped for
 * `FALLBACK_COOLDOWN_MS` — tried again after that, so topped-up credit is
 * picked up without a redeploy. While it is skipped, a backup that fails the
 * same way hands the call back to the primary rather than failing it.
 *
 * The backup is built only when first needed, so a missing backup key costs
 * nothing until the moment it matters, and then the original error is what
 * the customer's request fails with.
 */
export function withFallback(
  primary: StoryProvider,
  loadBackup: () => Promise<StoryProvider>,
  state: FallbackState = SHARED_FALLBACK_STATE,
  now: () => number = Date.now,
): StoryProvider {
  let backup: Promise<StoryProvider> | undefined;
  const getBackup = () => {
    backup ??= loadBackup().catch((error) => {
      backup = undefined;
      throw error;
    });
    return backup;
  };

  const run = async <T>(call: (provider: StoryProvider) => Promise<T>, signal?: AbortSignal): Promise<T> => {
    const skipPrimary = now() < state.primaryDownUntil;
    const first = skipPrimary ? getBackup() : Promise.resolve(primary);
    const second = skipPrimary ? () => Promise.resolve(primary) : getBackup;

    let firstProvider: StoryProvider;
    try {
      firstProvider = await first;
    } catch (setupError) {
      // Only reachable while the primary is skipped: the backup could not
      // even be built, so the primary is all there is.
      console.error("[ourTailTales] Fallback provider not available:", setupError);
      return call(primary);
    }

    try {
      return await call(firstProvider);
    } catch (error) {
      const reason = fallbackReason(error);
      if (!reason || signal?.aborted) throw error;

      let secondProvider: StoryProvider;
      try {
        secondProvider = await second();
      } catch (setupError) {
        console.error("[ourTailTales] Fallback provider not available:", setupError);
        throw error;
      }
      if (!skipPrimary && reason === "quota") state.primaryDownUntil = now() + FALLBACK_COOLDOWN_MS;
      if (skipPrimary) state.primaryDownUntil = 0;
      console.warn(
        `[ourTailTales] ${firstProvider.id} failed (${reason}); writing with ${secondProvider.id} instead.`,
      );
      return call(secondProvider);
    }
  };

  return {
    id: primary.id,
    model: primary.model,
    generateStory: (chapter, signal, options) =>
      run((provider) => provider.generateStory(chapter, signal, options), signal),
    generateProfile: (request, signal, options) =>
      run((provider) => provider.generateProfile(request, signal, options), signal),
  };
}
