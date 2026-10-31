import { beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn();
const clientOptions = vi.fn();

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create };
    constructor(options: unknown) {
      clientOptions(options);
    }
  },
}));

import { createAnthropicProvider, toJsonSchema } from "@/lib/ai/anthropic";
import { PROFILE_SCHEMA, RESPONSE_SCHEMA } from "@/lib/ai/gemini";
import type { StoryRequest } from "@/types/story";
import { SCENE_IDS } from "@/types/theme";

const chapter: StoryRequest = {
  petName: "Rocket",
  lifespan: "",
  dateLabel: "Spring 2016",
  photoCount: 10,
  selectedCount: 8,
  places: [],
  seasons: [],
  thumbnails: ["data:image/jpeg;base64,AAAA"],
  chapterNumber: 1,
  chapterCount: 5,
};

const story = JSON.stringify({
  title: "The Lawn Was His",
  dateLabel: "Spring 2016",
  blurb: "Spring meant one thing: the lawn.",
});

function reply(text: string, extra: Record<string, unknown> = {}) {
  return {
    content: [{ type: "text", text }],
    stop_reason: "end_turn",
    usage: {
      input_tokens: 1200,
      output_tokens: 90,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
      output_tokens_details: { thinking_tokens: 0 },
    },
    ...extra,
  };
}

describe("the Claude provider's cost settings", () => {
  beforeEach(() => {
    create.mockReset();
    process.env.ANTHROPIC_API_KEY = "test";
    delete process.env.ANTHROPIC_MODEL;
  });

  it("uses Haiku 5.5 with thinking off, low effort and the shared schema", async () => {
    create.mockResolvedValue(reply(story));
    const usage = vi.fn();
    const draft = await createAnthropicProvider().generateStory(chapter, undefined, { onUsage: usage });

    expect(draft.title).toBe("The Lawn Was His");
    const request = create.mock.calls[0]![0];
    expect(request.model).toBe("claude-haiku-5-5");
    expect(request.thinking).toEqual({ type: "disabled" });
    expect(request.output_config.effort).toBe("low");
    // Haiku 5.5 refuses temperature outright; sending it would push every
    // call onto the retry, with thinking back on.
    expect(request.temperature).toBeUndefined();
    expect(request.output_config.format.type).toBe("json_schema");
    expect(request.output_config.format.schema).toEqual(toJsonSchema(RESPONSE_SCHEMA));
    expect(request.max_tokens).toBeLessThanOrEqual(3000);
    expect(request.tools).toBeUndefined();
    expect(usage).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "chapter",
        model: "claude-haiku-5-5",
        inputTokens: 1200,
        outputTokens: 90,
        images: 1,
      }),
    );
  });

  it("honours ANTHROPIC_MODEL", async () => {
    process.env.ANTHROPIC_MODEL = "claude-sonnet-5-5";
    create.mockResolvedValue(reply(story));
    const provider = createAnthropicProvider();
    await provider.generateStory(chapter);
    expect(provider.model).toBe("claude-sonnet-5-5");
    expect(create.mock.calls[0]![0].model).toBe("claude-sonnet-5-5");
  });

  it("reports thinking apart from the written output", async () => {
    create.mockResolvedValue(
      reply(story, {
        usage: {
          input_tokens: 1000,
          output_tokens: 300,
          output_tokens_details: { thinking_tokens: 200 },
        },
      }),
    );
    const usage = vi.fn();
    await createAnthropicProvider().generateStory(chapter, undefined, { onUsage: usage });
    expect(usage).toHaveBeenCalledWith(
      expect.objectContaining({ outputTokens: 100, thinkingTokens: 200 }),
    );
  });

  it("asks again with the model's defaults when it rejects a setting", async () => {
    create
      .mockRejectedValueOnce(Object.assign(new Error("400 thinking.type: disabled is not supported"), { status: 400 }))
      .mockResolvedValueOnce(reply(story));
    const draft = await createAnthropicProvider().generateStory(chapter);

    expect(draft.title).toBe("The Lawn Was His");
    expect(create).toHaveBeenCalledTimes(2);
    const second = create.mock.calls[1]![0];
    expect(second.thinking).toBeUndefined();
    expect(second.temperature).toBeUndefined();
    expect(second.output_config.effort).toBeUndefined();
    expect(second.output_config.format.type).toBe("json_schema");
  });

  it("does not hide other failures behind the retry", async () => {
    create.mockRejectedValue(Object.assign(new Error("529 overloaded"), { status: 529 }));
    await expect(createAnthropicProvider().generateStory(chapter)).rejects.toThrow("529");
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("treats a refusal as a failure, not as a chapter", async () => {
    create.mockResolvedValue(reply("{}", { stop_reason: "refusal" }));
    await expect(createAnthropicProvider().generateStory(chapter)).rejects.toThrow(/declined/);
  });

  it("names the workspace when ANTHROPIC_WORKSPACE_ID is set, for a personal key", () => {
    clientOptions.mockReset();
    delete process.env.ANTHROPIC_WORKSPACE_ID;
    createAnthropicProvider();
    expect(clientOptions.mock.calls[0]![0].defaultHeaders).toBeUndefined();

    process.env.ANTHROPIC_WORKSPACE_ID = "wrkspc_01Test";
    createAnthropicProvider();
    expect(clientOptions.mock.calls[1]![0].defaultHeaders).toEqual({
      "anthropic-workspace-id": "wrkspc_01Test",
    });
    delete process.env.ANTHROPIC_WORKSPACE_ID;
  });

  it("fails loudly without a key", () => {
    delete process.env.ANTHROPIC_API_KEY;
    expect(() => createAnthropicProvider()).toThrow(/ANTHROPIC_API_KEY/);
  });
});

describe("the Claude profile call", () => {
  beforeEach(() => {
    create.mockReset();
    process.env.ANTHROPIC_API_KEY = "test";
    delete process.env.ANTHROPIC_MODEL;
  });

  const answer = (extra: Record<string, unknown>) =>
    reply(
      JSON.stringify({
        appearance: "a caramel dog",
        accessories: [],
        motifs: [],
        palettes: [],
        ...extra,
      }),
    );

  it("labels each photograph and sends only real images", async () => {
    create.mockResolvedValue(answer({ coverPhoto: 2 }));
    const profile = await createAnthropicProvider().generateProfile({
      petName: "Biscuit",
      thumbnails: [
        "data:image/jpeg;base64,AAAA",
        "data:text/html;base64,PHA+",
        "data:image/png;base64,BBBB",
      ],
    });

    const content = create.mock.calls[0]![0].messages[0].content;
    expect(content.slice(1)).toEqual([
      { type: "text", text: "Photograph 1:" },
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "AAAA" } },
      { type: "text", text: "(That was photograph 1.)" },
      { type: "text", text: "Photograph 2:" },
      { type: "image", source: { type: "base64", media_type: "image/png", data: "BBBB" } },
      { type: "text", text: "(That was photograph 2.)" },
    ]);
    // The model's second picture was the browser's third thumbnail.
    expect(profile.coverIndex).toBe(2);
    expect(create.mock.calls[0]![0].output_config.format.schema).toEqual(toJsonSchema(PROFILE_SCHEMA));
  });
});

describe("toJsonSchema", () => {
  const schema = toJsonSchema(RESPONSE_SCHEMA) as {
    type: string;
    properties: Record<string, Record<string, unknown>>;
    required: string[];
    additionalProperties: boolean;
  };

  it("speaks JSON Schema rather than Gemini's dialect", () => {
    expect(schema.type).toBe("object");
    expect(schema.additionalProperties).toBe(false);
    expect(schema.properties.scene).toEqual(
      expect.objectContaining({ type: "string", enum: [...SCENE_IDS] }),
    );
    expect(schema.properties.scene!.format).toBeUndefined();
    expect(JSON.stringify(schema)).not.toMatch(/propertyOrdering|"OBJECT"|"STRING"/);
    const pages = schema.properties.pages as { items: Record<string, unknown> };
    expect(pages.items.additionalProperties).toBe(false);
    expect(pages.items.required).toEqual(["photos", "seen", "caption", "note"]);
  });

  it("asks what a page's pictures show before its caption", () => {
    const pages = schema.properties.pages as { items: { properties: Record<string, unknown> } };
    expect(Object.keys(pages.items.properties)).toEqual(["photos", "seen", "caption", "note"]);
  });

  it("keeps Gemini's property order, so the angle is decided first", () => {
    expect(Object.keys(schema.properties)).toEqual(RESPONSE_SCHEMA.propertyOrdering);
    expect(schema.required).toEqual(RESPONSE_SCHEMA.required);
  });
});
