import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  FALLBACK_COOLDOWN_MS,
  fallbackReason,
  resolveStoryProvider,
  withFallback,
  type FallbackState,
  type StoryProvider,
} from "@/lib/ai/provider";
import type { StoryDraft, StoryRequest } from "@/types/story";

const chapter = { petName: "Rocket", thumbnails: [] } as unknown as StoryRequest;
const draft = (title: string) => ({ title, dateLabel: "", blurb: "x" }) as StoryDraft;

function fake(id: string, generateStory: StoryProvider["generateStory"]): StoryProvider {
  return {
    id,
    model: `${id}-model`,
    generateStory,
    generateProfile: vi.fn(async () => ({ appearance: id, accessories: [], motifs: [], palettes: [] })),
  };
}

const quota = () =>
  Object.assign(new Error('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","message":"You exceeded your current quota"}}'), {
    status: 429,
  });

describe("fallbackReason", () => {
  it("sees running out of credit or quota", () => {
    expect(fallbackReason(quota())).toBe("quota");
    expect(fallbackReason(new Error("RESOURCE_EXHAUSTED"))).toBe("quota");
    expect(
      fallbackReason(Object.assign(new Error("Your credit balance is too low to access the Anthropic API"), { status: 400 })),
    ).toBe("quota");
    expect(fallbackReason(Object.assign(new Error("Billing account is not active"), { status: 403 }))).toBe("quota");
  });

  it("sees a provider that is down", () => {
    expect(fallbackReason(Object.assign(new Error("503 UNAVAILABLE"), { status: 503 }))).toBe("unavailable");
    expect(fallbackReason(Object.assign(new Error("Overloaded"), { status: 529 }))).toBe("unavailable");
  });

  it("leaves our own mistakes alone", () => {
    expect(fallbackReason(Object.assign(new Error("400 INVALID_ARGUMENT"), { status: 400 }))).toBeNull();
    expect(fallbackReason(new Error("The gemini model did not return usable JSON."))).toBeNull();
    expect(fallbackReason(Object.assign(new Error("aborted"), { name: "AbortError" }))).toBeNull();
  });
});

describe("withFallback", () => {
  let state: FallbackState;
  let clock: number;
  const now = () => clock;

  beforeEach(() => {
    state = { primaryDownUntil: 0 };
    clock = 1_000_000;
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("uses the primary while it works and never builds the backup", async () => {
    const loadBackup = vi.fn();
    const provider = withFallback(fake("gemini", async () => draft("G")), loadBackup, state, now);
    expect((await provider.generateStory(chapter)).title).toBe("G");
    expect(loadBackup).not.toHaveBeenCalled();
  });

  it("writes the chapter with the backup when the primary is out of credit", async () => {
    const primary = vi.fn(async (): Promise<StoryDraft> => {
      throw quota();
    });
    const backup = vi.fn(async () => draft("C"));
    const provider = withFallback(fake("gemini", primary), async () => fake("anthropic", backup), state, now);

    expect((await provider.generateStory(chapter)).title).toBe("C");
    // The next chapter skips the dead primary altogether…
    expect((await provider.generateStory(chapter)).title).toBe("C");
    expect(primary).toHaveBeenCalledTimes(1);
    expect(backup).toHaveBeenCalledTimes(2);

    // …until the cooldown is over, when topped-up credit is picked up.
    clock += FALLBACK_COOLDOWN_MS + 1;
    primary.mockImplementationOnce(async () => draft("G"));
    expect((await provider.generateStory(chapter)).title).toBe("G");
  });

  it("moves the profile call over too", async () => {
    const primary = fake("gemini", vi.fn());
    primary.generateProfile = vi.fn(async () => {
      throw quota();
    });
    const provider = withFallback(primary, async () => fake("anthropic", vi.fn()), state, now);
    expect((await provider.generateProfile({ petName: "B", thumbnails: [] })).appearance).toBe("anthropic");
  });

  it("moves one call over when the primary is merely down, without skipping it after", async () => {
    const primary = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error("503 UNAVAILABLE"), { status: 503 }))
      .mockResolvedValueOnce(draft("G"));
    const provider = withFallback(fake("gemini", primary), async () => fake("anthropic", async () => draft("C")), state, now);
    expect((await provider.generateStory(chapter)).title).toBe("C");
    expect((await provider.generateStory(chapter)).title).toBe("G");
  });

  it("does not hide other failures", async () => {
    const loadBackup = vi.fn();
    const provider = withFallback(
      fake("gemini", async () => {
        throw new Error("The gemini model returned an unexpected story shape.");
      }),
      loadBackup,
      state,
      now,
    );
    await expect(provider.generateStory(chapter)).rejects.toThrow(/unexpected story shape/);
    expect(loadBackup).not.toHaveBeenCalled();
  });

  it("fails with the original error when the backup cannot be built", async () => {
    const provider = withFallback(
      fake("gemini", async () => {
        throw quota();
      }),
      async () => {
        throw new Error("Missing environment variable: ANTHROPIC_API_KEY");
      },
      state,
      now,
    );
    await expect(provider.generateStory(chapter)).rejects.toThrow(/quota/);
  });

  it("does not fall back once the customer has gone", async () => {
    const controller = new AbortController();
    const loadBackup = vi.fn();
    const provider = withFallback(
      fake("gemini", async () => {
        controller.abort();
        throw quota();
      }),
      loadBackup,
      state,
      now,
    );
    await expect(provider.generateStory(chapter, controller.signal)).rejects.toThrow();
    expect(loadBackup).not.toHaveBeenCalled();
  });
});

describe("resolveStoryProvider", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it("is Gemini alone when no Claude key is set", async () => {
    process.env.GEMINI_API_KEY = "g";
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.AI_PROVIDER;
    delete process.env.AI_FALLBACK_PROVIDER;
    const provider = await resolveStoryProvider();
    expect(provider.id).toBe("gemini");
  });

  it("goes straight to Claude when the Gemini key is missing", async () => {
    delete process.env.GEMINI_API_KEY;
    process.env.ANTHROPIC_API_KEY = "a";
    delete process.env.AI_PROVIDER;
    delete process.env.AI_FALLBACK_PROVIDER;
    const provider = await resolveStoryProvider();
    expect(provider.id).toBe("anthropic");
  });

  it("can be turned off", async () => {
    delete process.env.GEMINI_API_KEY;
    process.env.ANTHROPIC_API_KEY = "a";
    process.env.AI_FALLBACK_PROVIDER = "none";
    delete process.env.AI_PROVIDER;
    await expect(resolveStoryProvider()).rejects.toThrow(/GEMINI_API_KEY/);
  });

  it("refuses a fallback it does not know", async () => {
    process.env.GEMINI_API_KEY = "g";
    process.env.AI_FALLBACK_PROVIDER = "openai";
    await expect(resolveStoryProvider()).rejects.toThrow(/AI_FALLBACK_PROVIDER/);
  });
});
