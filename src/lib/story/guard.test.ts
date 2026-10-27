import { describe, expect, it, vi } from "vitest";

import {
  EXAMPLE_CAPTIONS,
  EXAMPLE_GOOD_OPENINGS,
  EXAMPLE_TITLES,
  PROMPT_EXAMPLE_LINES,
} from "@/lib/ai/examples";
import {
  MIN_TRIMMED_WORDS,
  RETRY_BUDGET_MS,
  anglesShare,
  checkDraft,
  generateCheckedStory,
  matchedExample,
  matchedExampleInOpening,
  matchesExample,
  normalizeLine,
  sameLine,
  supportedDateLabel,
  tidyDateLabel,
  tidyTitle,
  trimWorn,
  withinLength,
  withoutWornSentences,
} from "@/lib/story/guard";
import { MAX_CAPTION_LENGTH } from "@/lib/book/page-plan";
import { MAX_BLURB_LENGTH, MAX_TITLE_LENGTH } from "@/lib/story/limits";
import * as lines from "@/lib/story/lines";
import { withoutUsedCaptions } from "@/lib/story/lines";
import type { StoryDraft, StoryRequest } from "@/types/story";

const chapter: StoryRequest = {
  petName: "Biscuit",
  lifespan: "",
  dateLabel: "Spring 2019",
  photoCount: 10,
  selectedCount: 8,
  places: [],
  seasons: ["spring"],
  thumbnails: [],
};

function draftOf(overrides: Partial<StoryDraft> = {}, captions: string[] = []): StoryDraft {
  return {
    title: "Mud Up to the Elbows",
    dateLabel: "Spring 2019",
    blurb: "March was mostly rain. Biscuit took that as an invitation and spent it outdoors anyway.",
    ...(captions.length > 0
      ? { pages: captions.map((caption, index) => ({ photos: [index + 1], caption })) }
      : {}),
    ...overrides,
  };
}

describe("normalizeLine", () => {
  it("ignores case, punctuation and accents", () => {
    expect(normalizeLine("  Nose first — as USUAL!  ")).toBe("nose first as usual");
    expect(normalizeLine("Somebody’s café")).toBe("somebodys cafe");
  });
});

describe("a line taken from the prompts' own examples", () => {
  it("is caught word for word, whatever the case and punctuation", () => {
    for (const example of PROMPT_EXAMPLE_LINES) {
      const shouted = example.toUpperCase().replace(/[,.]/g, "");
      expect(matchedExample(shouted) ?? matchedExampleInOpening(shouted)).not.toBeNull();
    }
  });

  it("is caught with a word or a name changed, in a line long enough to tell", () => {
    expect(matchedExample("Back at the lake by July")).toBe(EXAMPLE_CAPTIONS.lakeFlat);
    expect(matchedExample("Back at the lake in June")).toBe(EXAMPLE_CAPTIONS.lakeFlat);
    expect(matchedExample("The first warm week of July")).toBe(EXAMPLE_CAPTIONS.warmWeek);
    expect(matchedExample("Out into the sunny green garden")).toBe(EXAMPLE_CAPTIONS.guessedYard);
    expect(
      matchedExampleInOpening(
        "August in Denver was the kind of heat nobody argues with. Biscuit slept through it.",
      ),
    ).not.toBeNull();
    expect(
      matchedExampleInOpening(
        "Everything was new and most of it was far too tall. Biscuit got on with it.",
      ),
    ).not.toBeNull();
  });

  it("is caught sitting whole inside a longer line", () => {
    expect(matchedExample("Nose first, as usual, into the hedge")).toBe(
      EXAMPLE_CAPTIONS.noseFirst,
    );
    expect(matchedExample("Right by the fireplace this year")).toBe(EXAMPLE_CAPTIONS.fireplace);
    expect(matchedExample("Small Dog, Big House, Again")).toBe(EXAMPLE_TITLES.bigHouse);
    expect(
      matchedExampleInOpening(
        `Biscuit had a good spring. ${EXAMPLE_GOOD_OPENINGS.tooHot.split(". ")[1]}`,
      ),
    ).not.toBeNull();
  });

  it("is caught when a caption is a whole sentence of a quoted introduction", () => {
    expect(matchedExample("Everything was new and most of it was too tall")).not.toBeNull();
    expect(matchedExample("August in Farmington was the kind of heat nobody argues with!")).not.toBeNull();
  });

  it("leaves a line of the book's own alone", () => {
    for (const line of [
      "The long way round, twice",
      "June",
      "Three weeks of rain",
      "Home",
      "The house in the first week",
    ]) {
      expect(matchedExample(line)).toBeNull();
    }
    expect(matchedExampleInOpening(draftOf().blurb)).toBeNull();
  });

  it("does not take a short honest phrase for a reworded example", () => {
    // Four words, three of them shared with "Right by the fireplace".
    expect(matchedExample("Right by the door")).toBeNull();
    expect(matchesExample("Right by the door", EXAMPLE_CAPTIONS.fireplace)).toBe(false);
    expect(matchedExample("Right by the back door")).toBeNull();
    expect(matchedExample("Nose first, as ever")).toBeNull();
    expect(matchedExample("Too Cold To Bother")).toBeNull();
  });

  it("does not refuse a few words for turning up inside a longer example", () => {
    // Inside "Back at the lake by June", and none the worse for it.
    expect(matchedExample("Back at the lake")).toBeNull();
    expect(matchesExample("Back at the lake", EXAMPLE_CAPTIONS.lakeFlat)).toBe(false);
    expect(matchedExample("The first warm week")).toBeNull();
    // The other way round is still a copy.
    expect(matchesExample("Back at the lake by June, again", EXAMPLE_CAPTIONS.lakeFlat)).toBe(true);
  });

  it("only finds a contained example when the example has four words or more", () => {
    expect(matchesExample("Too hot to bother with", "Too Hot To Bother")).toBe(true);
    expect(matchesExample("Right by the lake", "Right by")).toBe(false);
    expect(matchesExample("Right by", "right by.")).toBe(true);
  });

  it("only calls it a rewording at six words and eight in ten shared", () => {
    // Five of six.
    expect(matchesExample("one two three four five six", "one two three four five nine")).toBe(true);
    // Four of five: too short to tell.
    expect(matchesExample("one two three four five", "one two three four nine")).toBe(false);
    // Seven of ten.
    expect(
      matchesExample("a b c d e f g x y z", "a b c d e f g h i j"),
    ).toBe(false);
  });
});

describe("an introduction and the examples that are not introductions", () => {
  it("is not refused for containing a quoted title or caption", () => {
    for (const blurb of [
      "It was too hot to bother with the yard. Biscuit stayed in until the evenings came back.",
      "Winter came early. Biscuit spent it right by the fireplace this year, and nobody argued.",
      "Nose first, as usual, and straight into the hedge. That was most of April.",
      "They were back at the lake by June and stayed until the weather turned.",
    ]) {
      expect(matchedExampleInOpening(blurb), blurb).toBeNull();
      expect(checkDraft(draftOf({ blurb }), chapter).blurbMatch).toBeNull();
    }
  });

  it("is still refused for a sentence of a quoted introduction, whole or reworded", () => {
    expect(matchedExampleInOpening(EXAMPLE_GOOD_OPENINGS.bigHouse)).not.toBeNull();
    expect(
      matchedExampleInOpening(
        "A long spring. Biscuit found the coolest room in the house early on and made the rest of the summer somebody else's problem.",
      ),
    ).not.toBeNull();
  });
});

describe("sameLine, for two lines of one book", () => {
  it("is the same line whatever the case and punctuation", () => {
    expect(sameLine("Three weeks of rain, all of it", "three weeks of rain all of it.")).toBe(true);
    expect(sameLine("Somebody’s café", "somebodys cafe")).toBe(true);
    expect(sameLine("", "")).toBe(false);
  });

  it.each([
    ["Summer at the lake", "Winter at the lake"],
    ["First swim of the year", "First snow of the year"],
    ["A quiet week in March", "A quiet week in April"],
    ["Two days at the coast", "Three days at the coast"],
    ["Back at the lake in June", "Back at the lake"],
    ["The slow middle of winter", "The long slow middle of winter"],
    ["Home by June", "Gone by June"],
  ])("lets an honest calendar pair through: %s / %s", (earlier, later) => {
    expect(sameLine(earlier, later)).toBe(false);

    // Within one response. (The one line here that is itself a rewording of
    // a prompt example is refused for that, and has its own test below.)
    if (matchedExample(earlier) === null) {
      const within = checkDraft(draftOf({}, [earlier, later]), chapter);
      expect(within.draft.pages?.map((page) => page.caption)).toEqual([earlier, later]);
    }

    // Against an earlier chapter's captions, and its titles.
    const across = checkDraft(draftOf({ title: later }, [later]), {
      alreadyUsed: { titles: [earlier], captions: [earlier] },
    });
    expect(across.draft.pages?.[0]?.caption).toBe(later);
    expect(across.titleRepeat).toBeNull();
    expect(across.droppedCaptions).toBe(0);
  });

  it("refuses 'Back at the lake in June' as an example reworded, never as a repeat", () => {
    // Six words, five of them "Back at the lake by June" in order: an example
    // copy whatever the rest of the book says. The shorter line is the book's.
    expect(matchedExample("Back at the lake in June")).toBe(EXAMPLE_CAPTIONS.lakeFlat);
    const { draft } = checkDraft(draftOf({}, ["Back at the lake in June", "Back at the lake"]), {
      alreadyUsed: { titles: [], captions: ["Back at the lake again"] },
    });
    expect(draft.pages?.map((page) => page.caption)).toEqual([undefined, "Back at the lake"]);
  });

  it("comes from a file with no imports, so the browser can use it", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(new URL("./lines.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/^\s*import\s/m);
    expect(lines.sameLine).toBe(sameLine);
    expect(lines.normalizeLine).toBe(normalizeLine);
  });
});

describe("withoutUsedCaptions", () => {
  const story = draftOf({ title: "Mud Season" }, ["Three weeks of rain", "Mud season", "Home"]);

  it("drops the captions a chapter that finished meanwhile already has", () => {
    const result = withoutUsedCaptions(story, ["three weeks of rain.", "HOME!"]);
    expect(result.pages).toEqual([
      { photos: [1] },
      { photos: [2], caption: "Mud season" },
      { photos: [3] },
    ]);
  });

  it("goes by exact equality, and never touches the title", () => {
    const result = withoutUsedCaptions(story, ["Four weeks of rain", "Mud Season, again"]);
    expect(result).toBe(story);
    expect(withoutUsedCaptions(story, ["Mud season"]).title).toBe("Mud Season");
  });

  it("leaves a story without pages, or a book without lines, as it was", () => {
    expect(withoutUsedCaptions(draftOf(), ["Home"])).toEqual(draftOf());
    expect(withoutUsedCaptions(story, [])).toBe(story);
    expect(withoutUsedCaptions(story, ["", "  "])).toBe(story);
  });
});

describe("the date label", () => {
  it("is kept when every year in it is one of the chapter's own", () => {
    expect(supportedDateLabel("Spring 2019", { dateLabel: "Mar – May 2019" })).toBe("Spring 2019");
    expect(
      supportedDateLabel("Winter 2019–2020", {
        dateLabel: "",
        photos: [
          { i: 1, on: "2019-12-28", orientation: "portrait" },
          { i: 2, on: "2020-01-03", orientation: "portrait" },
          { i: 3, orientation: "square" },
        ],
      }),
    ).toBe("Winter 2019–2020");
    // No year named: nothing to be wrong about.
    expect(supportedDateLabel("Early spring", { dateLabel: "2019" })).toBe("Early spring");
  });

  it("comes back empty when it names a year the chapter is not from", () => {
    expect(supportedDateLabel("Spring 2016", { dateLabel: "Spring 2019" })).toBe("");
    expect(supportedDateLabel("2019–2021", { dateLabel: "2019–2020" })).toBe("");
    expect(supportedDateLabel("Spring 2016", {})).toBe("");
  });

  it("is checked on every draft, so the store keeps the chapter's own label", () => {
    expect(checkDraft(draftOf({ dateLabel: "Spring 2016" }), chapter).draft.dateLabel).toBe("");
    expect(checkDraft(draftOf(), chapter).draft.dateLabel).toBe("Spring 2019");
  });
});

describe("checkDraft", () => {
  it("drops a caption copied from the examples and keeps its page", () => {
    const { draft, droppedCaptions } = checkDraft(
      draftOf({}, [EXAMPLE_CAPTIONS.lakeFlat, "Three weeks of rain"]),
      chapter,
    );
    // No caption: the page prints the month its photographs were taken.
    expect(draft.pages?.[0]).toEqual({ photos: [1] });
    expect(draft.pages?.[1]?.caption).toBe("Three weeks of rain");
    expect(droppedCaptions).toBe(1);
  });

  it("keeps the first of a caption repeated within one response", () => {
    const { draft, droppedCaptions } = checkDraft(
      draftOf({}, [
        "Three weeks of rain",
        "The long way round, twice",
        "three weeks of rain.",
        "Three weeks of rain",
        "Three whole weeks of rain",
      ]),
      chapter,
    );
    // Identical lines only: the last is a different line, and stays.
    expect(draft.pages?.map((page) => page.caption)).toEqual([
      "Three weeks of rain",
      "The long way round, twice",
      undefined,
      undefined,
      "Three whole weeks of rain",
    ]);
    expect(draft.pages?.every((page) => page.photos.length === 1)).toBe(true);
    expect(droppedCaptions).toBe(2);
  });

  it("drops a caption an earlier chapter already used", () => {
    const { draft } = checkDraft(draftOf({}, ["Three weeks of rain!", "Mud season"]), {
      alreadyUsed: { titles: [], captions: ["three weeks of rain"] },
    });
    expect(draft.pages?.map((page) => page.caption)).toEqual([undefined, "Mud season"]);
  });

  it("treats an empty caption as no caption", () => {
    const { draft, droppedCaptions } = checkDraft(draftOf({}, ["", "  "]), chapter);
    expect(draft.pages).toEqual([{ photos: [1] }, { photos: [2] }]);
    expect(droppedCaptions).toBe(0);
  });

  it("drops a caption that guesses he or she, unless the owner said", () => {
    const captions = ["Entirely pleased with himself", "Mud season"];
    expect(
      checkDraft(draftOf({}, captions), chapter).draft.pages?.map((page) => page.caption),
    ).toEqual([undefined, "Mud season"]);
    expect(
      checkDraft(draftOf({}, captions), { notes: "He hates the vacuum." }).draft.pages?.map(
        (page) => page.caption,
      ),
    ).toEqual(captions);
  });

  it("flags a title from the examples, and separately one from an earlier chapter", () => {
    const copied = checkDraft(draftOf({ title: "too hot to bother" }), chapter);
    expect(copied.titleMatch).toBe(EXAMPLE_TITLES.tooHot);
    expect(copied.titleRepeat).toBeNull();

    const repeated = checkDraft(draftOf(), {
      alreadyUsed: { titles: ["Mud up to the elbows"], captions: [] },
    });
    expect(repeated.titleRepeat).toBe("Mud up to the elbows");
    expect(repeated.titleMatch).toBeNull();

    const own = checkDraft(draftOf(), chapter);
    expect(own.titleMatch).toBeNull();
    expect(own.titleRepeat).toBeNull();
  });

  it("says which of the title and the introduction guessed he or she", () => {
    const title = checkDraft(draftOf({ title: "Her Side Of The Bed" }), chapter);
    expect([title.titleGuess, title.blurbGuess, title.guessedSex]).toEqual([true, false, true]);
    const blurb = checkDraft(draftOf({ blurb: "March was rain. He went out anyway." }), chapter);
    expect([blurb.titleGuess, blurb.blurbGuess, blurb.guessedSex]).toEqual([false, true, true]);
    const told = checkDraft(draftOf({ title: "Her Side Of The Bed" }), {
      notes: "The best girl.",
    });
    expect(told.guessedSex).toBe(false);
  });
});

describe("generateCheckedStory", () => {
  const copied = draftOf({
    title: EXAMPLE_TITLES.tooHot,
    blurb: EXAMPLE_GOOD_OPENINGS.tooHot,
  });

  it("returns a clean draft without asking twice", async () => {
    const generateStory = vi.fn().mockResolvedValue(draftOf());
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(draft).toEqual(draftOf());
    expect(generateStory).toHaveBeenCalledTimes(1);
  });

  it("asks once more when the title or introduction is an example, naming what was refused", async () => {
    const generateStory = vi.fn().mockResolvedValueOnce(copied).mockResolvedValueOnce(draftOf());
    const draft = await generateCheckedStory({ generateStory }, chapter);

    expect(draft.title).toBe("Mud Up to the Elbows");
    expect(generateStory).toHaveBeenCalledTimes(2);
    const retry = generateStory.mock.calls[1]![2];
    expect(retry.isRetry).toBe(true);
    expect(retry.rejected).toContain(EXAMPLE_TITLES.tooHot);
    expect(retry.rejected).toContain(EXAMPLE_GOOD_OPENINGS.tooHot);
  });

  it("blanks what is still copied after the second attempt, and never asks a third time", async () => {
    const generateStory = vi.fn().mockResolvedValue(copied);
    const draft = await generateCheckedStory({ generateStory }, chapter);

    // Empty fields leave the chapter with the title and introduction it had.
    expect(draft.title).toBe("");
    expect(draft.blurb).toBe("");
    expect(draft.dateLabel).toBe("Spring 2019");
    expect(generateStory).toHaveBeenCalledTimes(2);
  });

  it("keeps the good half of a draft whose other half was copied twice", async () => {
    const generateStory = vi.fn().mockResolvedValue(draftOf({ title: EXAMPLE_TITLES.bigHouse }));
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(draft.title).toBe("");
    expect(draft.blurb).toBe(draftOf().blurb);
  });

  it("does not fail a chapter because the second attempt failed", async () => {
    const generateStory = vi
      .fn()
      .mockResolvedValueOnce(draftOf({ title: EXAMPLE_TITLES.tooHot }))
      .mockRejectedValueOnce(new Error("503 overloaded"));
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(draft.title).toBe("");
    expect(draft.blurb).toBe(draftOf().blurb);
  });

  describe("a title another chapter already has", () => {
    const later: StoryRequest = {
      ...chapter,
      alreadyUsed: { titles: ["Mud up to the elbows", "The Long Way Round"], captions: [] },
    };

    it("is asked for once more, with the refused title named", async () => {
      const generateStory = vi
        .fn()
        .mockResolvedValueOnce(draftOf())
        .mockResolvedValueOnce(draftOf({ title: "Rain, Mostly" }));
      const draft = await generateCheckedStory({ generateStory }, later);
      expect(draft.title).toBe("Rain, Mostly");
      expect(generateStory).toHaveBeenCalledTimes(2);
      expect(generateStory.mock.calls[1]![2].rejected).toContain("Mud Up to the Elbows");
    });

    it("keeps the second title when that is a repeat too, made distinct — never the chapter default", async () => {
      const generateStory = vi
        .fn()
        .mockResolvedValueOnce(draftOf())
        .mockResolvedValueOnce(draftOf({ title: "The long way round" }));
      const draft = await generateCheckedStory({ generateStory }, later);
      // A book never prints one title twice: the newcomer owns up to it.
      expect(draft.title).toBe("The long way round, Again");
      expect(generateStory).toHaveBeenCalledTimes(2);
    });

    it("keeps the repeated title when the second attempt fails or copies an example", async () => {
      const failed = vi
        .fn()
        .mockResolvedValueOnce(draftOf())
        .mockRejectedValueOnce(new Error("503 overloaded"));
      expect((await generateCheckedStory({ generateStory: failed }, later)).title).toBe(
        "Mud Up to the Elbows, Again",
      );

      const copiedSecond = vi
        .fn()
        .mockResolvedValueOnce(draftOf())
        .mockResolvedValueOnce(draftOf({ title: EXAMPLE_TITLES.tooHot }));
      expect((await generateCheckedStory({ generateStory: copiedSecond }, later)).title).toBe(
        "Mud Up to the Elbows, Again",
      );
    });

    it("does not ask again for a title that only resembles an earlier one", async () => {
      const generateStory = vi.fn().mockResolvedValue(draftOf({ title: "Mud Up to the Knees" }));
      const draft = await generateCheckedStory({ generateStory }, later);
      expect(draft.title).toBe("Mud Up to the Knees");
      expect(generateStory).toHaveBeenCalledTimes(1);
    });
  });

  describe("a guessed he or she", () => {
    const guessed = draftOf({ blurb: "March was mostly rain. He spent it outdoors anyway." });

    it("tells the second attempt what was wrong with the first", async () => {
      const generateStory = vi.fn().mockResolvedValueOnce(guessed).mockResolvedValueOnce(draftOf());
      const draft = await generateCheckedStory({ generateStory }, chapter);
      expect(draft.blurb).toBe(draftOf().blurb);
      expect(generateStory).toHaveBeenCalledTimes(2);
      expect(generateStory.mock.calls[0]![2]?.guessedSex).toBeUndefined();
      const retry = generateStory.mock.calls[1]![2];
      expect(retry.guessedSex).toBe(true);
      expect(retry.isRetry).toBe(true);
      expect(retry.rejected).toEqual([]);
    });

    it("blanks an introduction that still guesses, so the guess never prints", async () => {
      const generateStory = vi.fn().mockResolvedValue(guessed);
      const draft = await generateCheckedStory({ generateStory }, chapter);
      expect(generateStory).toHaveBeenCalledTimes(2);
      expect(draft.blurb).toBe("");
      expect(draft.title).toBe("Mud Up to the Elbows");
    });

    it("blanks a title that still guesses, and keeps the introduction", async () => {
      const generateStory = vi.fn().mockResolvedValue(draftOf({ title: "His Kind Of Weather" }));
      const draft = await generateCheckedStory({ generateStory }, chapter);
      expect(draft.title).toBe("");
      expect(draft.blurb).toBe(draftOf().blurb);
    });

    it("does not print the guess when the second attempt fails", async () => {
      const generateStory = vi
        .fn()
        .mockResolvedValueOnce(guessed)
        .mockRejectedValueOnce(new Error("503 overloaded"));
      expect((await generateCheckedStory({ generateStory }, chapter)).blurb).toBe("");
    });

    it("is not a guess when the owner said", async () => {
      const generateStory = vi.fn().mockResolvedValue(guessed);
      const draft = await generateCheckedStory(
        { generateStory },
        { ...chapter, notes: "Such a good boy." },
      );
      expect(draft.blurb).toBe(guessed.blurb);
      expect(generateStory).toHaveBeenCalledTimes(1);
    });
  });

  it("takes each of the title and the introduction from whichever draft has a printable one", async () => {
    const generateStory = vi
      .fn()
      .mockResolvedValueOnce(draftOf({ title: EXAMPLE_TITLES.tooHot }))
      .mockResolvedValueOnce(
        draftOf({ title: "Rain, Mostly", blurb: EXAMPLE_GOOD_OPENINGS.bigHouse }),
      );
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(draft.title).toBe("Rain, Mostly");
    expect(draft.blurb).toBe(draftOf().blurb);
  });

  describe("the time budget", () => {
    /** A clock that reads `first` at the start and `then` once a draft is back. */
    const clock = (elapsed: number) => {
      const readings = [1_000, 1_000 + elapsed];
      return () => readings.shift() ?? 1_000 + elapsed;
    };

    it("skips the second attempt once 25 seconds have gone, and returns the first draft's usable form", async () => {
      const generateStory = vi.fn().mockResolvedValue(copied);
      const draft = await generateCheckedStory({ generateStory }, chapter, undefined, undefined, {
        now: clock(RETRY_BUDGET_MS + 1),
      });
      expect(generateStory).toHaveBeenCalledTimes(1);
      expect(draft.title).toBe("");
      expect(draft.blurb).toBe("");
      expect(draft.dateLabel).toBe("Spring 2019");
    });

    it("keeps a repeated title, made distinct, rather than blank it when there is no time to ask again", async () => {
      const generateStory = vi.fn().mockResolvedValue(draftOf());
      const draft = await generateCheckedStory(
        { generateStory },
        { ...chapter, alreadyUsed: { titles: ["Mud up to the elbows"], captions: [] } },
        undefined,
        undefined,
        { now: clock(40_000) },
      );
      expect(generateStory).toHaveBeenCalledTimes(1);
      expect(draft.title).toBe("Mud Up to the Elbows, Again");
    });

    it("still asks again at exactly the budget and under it", async () => {
      expect(RETRY_BUDGET_MS).toBe(25_000);
      for (const elapsed of [0, 24_999, RETRY_BUDGET_MS]) {
        const generateStory = vi.fn().mockResolvedValueOnce(copied).mockResolvedValueOnce(draftOf());
        const draft = await generateCheckedStory({ generateStory }, chapter, undefined, undefined, {
          now: clock(elapsed),
        });
        expect(generateStory).toHaveBeenCalledTimes(2);
        expect(draft.title).toBe("Mud Up to the Elbows");
      }
    });

    it("takes the budget from the caller when given one", async () => {
      const generateStory = vi.fn().mockResolvedValue(copied);
      await generateCheckedStory({ generateStory }, chapter, undefined, undefined, {
        now: clock(5_000),
        retryBudgetMs: 4_000,
      });
      expect(generateStory).toHaveBeenCalledTimes(1);
    });
  });

  it("still fails when the first attempt fails", async () => {
    const generateStory = vi.fn().mockRejectedValue(new Error("503 overloaded"));
    await expect(generateCheckedStory({ generateStory }, chapter)).rejects.toThrow("503");
  });
});

describe("the chapter's scene through the guard", () => {
  const copied = draftOf({
    title: EXAMPLE_TITLES.tooHot,
    blurb: EXAMPLE_GOOD_OPENINGS.tooHot,
  });

  it("is kept on a draft the checks change", () => {
    const check = checkDraft(
      draftOf({ scene: "forest", dateLabel: "Spring 2016" }, [EXAMPLE_CAPTIONS.lens]),
      chapter,
    );
    expect(check.draft.scene).toBe("forest");
    expect(check.draft.dateLabel).toBe("");
  });

  it("is returned with a clean first draft", async () => {
    const generateStory = vi.fn().mockResolvedValue(draftOf({ scene: "beach" }));
    expect((await generateCheckedStory({ generateStory }, chapter)).scene).toBe("beach");
  });

  it("comes from the retry when the retry wins", async () => {
    const generateStory = vi
      .fn()
      .mockResolvedValueOnce({ ...copied, scene: "beach" })
      .mockResolvedValueOnce(draftOf({ scene: "lake" }));
    expect((await generateCheckedStory({ generateStory }, chapter)).scene).toBe("lake");
  });

  it("is taken from the other draft when the winning one has none", async () => {
    const generateStory = vi
      .fn()
      .mockResolvedValueOnce({ ...copied, scene: "snow" })
      .mockResolvedValueOnce(draftOf());
    expect((await generateCheckedStory({ generateStory }, chapter)).scene).toBe("snow");
  });

  it("is kept when the retry fails and the first draft is returned", async () => {
    const generateStory = vi
      .fn()
      .mockResolvedValueOnce({ ...copied, scene: "city" })
      .mockRejectedValueOnce(new Error("503"));
    expect((await generateCheckedStory({ generateStory }, chapter)).scene).toBe("city");
  });

  it("is never invented when neither draft has one", async () => {
    const generateStory = vi.fn().mockResolvedValueOnce(copied).mockResolvedValueOnce(draftOf());
    expect(await generateCheckedStory({ generateStory }, chapter)).not.toHaveProperty("scene");
  });
});

describe("a page's note, for the second photograph of a pair", () => {
  const withNote = (note: string, photos = [1, 2]): StoryDraft =>
    draftOf({ pages: [{ photos, caption: "Hat on, eyes on the treats", note }] });

  it("is kept when it is the page's own true sentence", () => {
    const { draft, droppedNotes } = checkDraft(
      withNote("Biscuit has found the one dry spot on the lawn and is not sharing it."),
      chapter,
    );
    expect(draft.pages![0]!.note).toBe("Biscuit has found the one dry spot on the lawn and is not sharing it.");
    expect(droppedNotes).toBe(0);
  });

  it("is held to every rule a caption is", () => {
    for (const note of [
      EXAMPLE_CAPTIONS.noseFirst,
      "She has found the one dry spot on the lawn.",
      "Right up against the lens again.",
      "A last goodbye to the garden.",
      // The page's own caption again is not a second line.
      "Hat on, eyes on the treats",
    ]) {
      const { draft, droppedNotes } = checkDraft(withNote(note), chapter);
      expect(draft.pages![0]!.note, note).toBeUndefined();
      expect(droppedNotes, note).toBe(1);
      // The caption is not taken down with it.
      expect(draft.pages![0]!.caption).toBe("Hat on, eyes on the treats");
    }
  });

  it("is dropped on a page that is not a pair, and when it runs past a note's length", () => {
    expect(checkDraft(withNote("Ears up.", [1, 2, 3]), chapter).draft.pages![0]!.note).toBeUndefined();
    expect(checkDraft(withNote("word ".repeat(60)), chapter).draft.pages![0]!.note).toBeUndefined();
  });

  it("is not a line another chapter already printed", () => {
    const used = { ...chapter, alreadyUsed: { titles: [], captions: ["Ears up, nose in the wind."] } };
    expect(checkDraft(withNote("Ears up, nose in the wind."), used).draft.pages![0]!.note).toBeUndefined();
  });
});

describe("the closing page's line", () => {
  it("is kept when it passes, and dropped when it guesses, says goodbye or copies an example", () => {
    expect(checkDraft(draftOf({ closingLine: "Biscuit, first through every door" }), chapter).draft.closingLine).toBe(
      "Biscuit, first through every door",
    );
    for (const line of [
      "His spot by the door, always",
      "Goodbye, sweet Biscuit",
      EXAMPLE_TITLES.bigHouse,
      "x".repeat(120),
    ]) {
      expect(checkDraft(draftOf({ closingLine: line }), chapter).draft, line).not.toHaveProperty("closingLine");
    }
  });

  it("survives a retry from whichever draft wrote one", async () => {
    const copied = draftOf({ title: EXAMPLE_TITLES.bigHouse, closingLine: "Biscuit, first through every door" });
    const generateStory = vi.fn().mockResolvedValueOnce(copied).mockResolvedValueOnce(draftOf());
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(draft.closingLine).toBe("Biscuit, first through every door");
  });
});

describe("an ending in a book whose pet is alive or may be", () => {
  it("costs the title and is asked for again, saying why", async () => {
    const ending = draftOf({ title: "Years Here Ending" });
    const generateStory = vi.fn().mockResolvedValueOnce(ending).mockResolvedValueOnce(draftOf());
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(generateStory).toHaveBeenCalledTimes(2);
    expect(generateStory.mock.calls[1]![2]).toMatchObject({ wroteAnEnding: true, isRetry: true });
    expect(generateStory.mock.calls[1]![2].rejected).toContain("Years Here Ending");
    expect(draft.title).toBe("Mud Up to the Elbows");
  });

  it("is caught in the introduction too, and never printed if the retry repeats it", async () => {
    const ending = draftOf({ blurb: "These final years moved steadily through the city, and the paths grew familiar." });
    const generateStory = vi.fn().mockResolvedValue(ending);
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(draft.blurb).toBe("");
  });

  it("is allowed in a memorial, where only a goodbye is refused", () => {
    const memorial = { ...chapter, stillHere: false };
    const final = checkDraft(draftOf({ title: "The Final Years" }), memorial);
    expect(final.titleEnding).toBe(false);
    expect(checkDraft(draftOf({ title: "Goodbye, Old Friend" }), memorial).titleEnding).toBe(true);
  });

  it("leaves a true line about a season or a walk alone", () => {
    for (const line of [
      "The last week of June, mostly in the shade",
      "At the end of a long walk, still pulling",
      "A never-ending supply of sticks",
    ]) {
      expect(checkDraft(draftOf({ title: line }), chapter).titleEnding, line).toBe(false);
    }
  });

  it("drops a caption that speaks of one", () => {
    const { draft, droppedCaptions } = checkDraft(
      draftOf({}, ["Pepper keeping watch through the final days"]),
      chapter,
    );
    expect(draft.pages![0]).not.toHaveProperty("caption");
    expect(droppedCaptions).toBe(1);
  });
});

describe("a date label in the book's one style", () => {
  it("writes every range the same way", () => {
    expect(tidyDateLabel("March to August 2009")).toBe("March – August 2009");
    expect(tidyDateLabel("October - December 2009")).toBe("October – December 2009");
    expect(tidyDateLabel("March — August 2009")).toBe("March – August 2009");
    expect(tidyDateLabel("2014 to 2017")).toBe("2014–2017");
    expect(tidyDateLabel("2014-2017")).toBe("2014–2017");
    expect(tidyDateLabel("September 2011 to September 2012")).toBe("September 2011 – September 2012");
  });

  it("keeps the dates and drops a place copied in from the book's outline", () => {
    expect(tidyDateLabel("Sep 2011 – Sep 2012 · Washington")).toBe("September 2011 – September 2012");
    expect(tidyDateLabel("2014–2017 | Washington")).toBe("2014–2017");
  });

  it("names the month in full", () => {
    expect(tidyDateLabel("Nov 2014 – Jan 2017")).toBe("November 2014 – January 2017");
    expect(tidyDateLabel("Sept. 2012")).toBe("September 2012");
    expect(tidyDateLabel("May 2013")).toBe("May 2013");
    // Never inside a word.
    expect(tidyDateLabel("Decorations, 2012")).toBe("Decorations, 2012");
  });

  it("leaves a single season or month, and a hyphenated word, alone", () => {
    expect(tidyDateLabel("Winter 2010")).toBe("Winter 2010");
    expect(tidyDateLabel("Mid-August 2013")).toBe("Mid-August 2013");
  });

  it("is applied to the label a draft comes back with", () => {
    const label = checkDraft(draftOf({ dateLabel: "March to August 2019" }), {
      ...chapter,
      dateLabel: "2019",
    }).draft.dateLabel;
    expect(label).toBe("March – August 2019");
  });
});


describe("an introduction that opens the way another chapter's does", () => {
  const book = {
    chapters: [
      { n: 1, dates: "March 2019", photos: 5, title: "Mud", opening: "Between heavy snowfalls and busy rooms, Biscuit kept going." },
      { n: 2, dates: "May 2019", photos: 5 },
    ],
  };
  const second = { ...chapter, chapterNumber: 2, book };

  it("is caught by its first word, and printed rather than asked for again", async () => {
    const echo = draftOf({ blurb: "Between two moves, Biscuit made a habit of the long hallways." });
    expect(checkDraft(echo, second).blurbEcho).toBe(book.chapters[0]!.opening);

    // The prompt's to prevent: a second call for it took books to two calls a chapter.
    const generateStory = vi.fn().mockResolvedValue(echo);
    const draft = await generateCheckedStory({ generateStory }, second);
    expect(generateStory).toHaveBeenCalledTimes(1);
    expect(draft.blurb).toBe(echo.blurb);
  });

  it("is asked for again when it opens on the same filler, \"Between this and that,\"", async () => {
    const echo = draftOf({ blurb: "Between the lawn and the long hallways, Biscuit made a habit of it." });
    const check = checkDraft(echo, second);
    expect(check.stale).toContain("Between the lawn and the long hallways,");
    expect(check.trimmed).toBeNull();
    const generateStory = vi.fn().mockResolvedValueOnce(echo).mockResolvedValueOnce(draftOf());
    await generateCheckedStory({ generateStory }, second);
    expect(generateStory).toHaveBeenCalledTimes(2);
    expect(generateStory.mock.calls[1]![2].stale).toContain("Between the lawn and the long hallways,");
  });

  it("is not an echo of its own chapter, or of a chapter not yet written", () => {
    expect(checkDraft(draftOf(), second).blurbEcho).toBeNull();
    const own = { ...chapter, chapterNumber: 1, book };
    expect(checkDraft(draftOf({ blurb: "Between the lawn and the hall." }), own).blurbEcho).toBeNull();
  });
});


describe("a title in the book's one case style", () => {
  it("puts the small joining words in lower case, except at the start", () => {
    expect(tidyTitle("Steps And Visitors")).toBe("Steps and Visitors");
    expect(tidyTitle("Through Winter And Bloom")).toBe("Through Winter and Bloom");
    expect(tidyTitle("The Lawn Was His")).toBe("The Lawn Was His");
    expect(tidyTitle("A Desk and a Garden")).toBe("A Desk and a Garden");
  });

  it("is applied to the title a draft comes back with", () => {
    expect(checkDraft(draftOf({ title: "Corridors And Crowds" }), chapter).draft.title).toBe(
      "Corridors and Crowds",
    );
  });
});

describe("a title in the same this-and-that shape as one already written", () => {
  const book = {
    chapters: [
      { n: 1, dates: "March 2019", photos: 5, title: "Snow and Visitors" },
      { n: 2, dates: "May 2019", photos: 5 },
    ],
  };
  const second = { ...chapter, chapterNumber: 2, book };

  it("is noticed, and printed rather than asked for again", async () => {
    const pair = draftOf({ title: "Steps and Visitors" });
    expect(checkDraft(pair, second).titleShapeEcho).toBe("Snow and Visitors");
    const generateStory = vi.fn().mockResolvedValue(pair);
    const draft = await generateCheckedStory({ generateStory }, second);
    expect(generateStory).toHaveBeenCalledTimes(1);
    expect(draft.title).toBe("Steps and Visitors");
  });

  it("leaves a title of another shape alone", () => {
    expect(checkDraft(draftOf({ title: "Parties in the Snow" }), second).titleShapeEcho).toBeNull();
  });
});


describe("worn phrases in an introduction", () => {
  const seasons = draftOf({
    blurb: "Heavy snow drifts gave way to open grass as the months went on. Biscuit spent the stretch bouncing through deep banks and keeping close to visitors on the lawn.",
  });

  it("are named on the retry", async () => {
    const generateStory = vi.fn().mockResolvedValueOnce(seasons).mockResolvedValueOnce(draftOf());
    await generateCheckedStory({ generateStory }, chapter);
    expect(generateStory).toHaveBeenCalledTimes(2);
    expect(generateStory.mock.calls[1]![2].stale).toContain("gave way to");
  });

  it("are trimmed away when the retry is no better and the rest stands on its own", async () => {
    const generateStory = vi.fn().mockResolvedValue(seasons);
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(draft.blurb).toBe(
      "Biscuit spent the stretch bouncing through deep banks and keeping close to visitors on the lawn.",
    );
  });

  it("give way to the other draft's introduction when trimming would leave too little", async () => {
    const short = draftOf({ blurb: "Winter gave way to spring. Snow, then grass." });
    const clean = draftOf({
      title: EXAMPLE_TITLES.bigHouse,
      blurb: "Party hats in October, a police car in December, and the deepest snow the lawn had seen.",
    });
    const generateStory = vi.fn().mockResolvedValueOnce(short).mockResolvedValueOnce(clean);
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(draft.blurb).toBe(clean.blurb);
  });

  it("are trimmed without another call when the rest stands on its own", async () => {
    const long = draftOf({
      blurb:
        "Heavy snow gave way to open grass by April. Biscuit claimed the front step every morning and barked at the mail van. " +
        "Afternoons went to the long hallway, where a tennis ball rolled further than anywhere else.",
    });
    expect(checkDraft(long, chapter).trimmed).not.toBeNull();
    const generateStory = vi.fn().mockResolvedValue(long);
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(generateStory).toHaveBeenCalledTimes(1);
    expect(draft.blurb).not.toContain("gave way to");
    expect(draft.blurb).toContain("mail van");
  });

  it("let filler every book has stand when taking it out would leave too little, without a second call", async () => {
    const filler = draftOf({
      blurb: "Visitors came and went all spring. Biscuit kept the front step and barked at the mail van.",
    });
    const check = checkDraft(filler, chapter);
    expect(check.stale).toEqual([]);
    expect(check.stock).toEqual(["came and went"]);
    expect(check.trimmed).toBe(filler.blurb);
    const generateStory = vi.fn().mockResolvedValue(filler);
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(generateStory).toHaveBeenCalledTimes(1);
    expect(draft.blurb).toBe(filler.blurb);
  });

  it("take out only the season sentence when taking the filler too would leave too little", () => {
    const blurb =
      "Winter gave way to spring. Visitors came and went at the door all through March and April. " +
      "Biscuit kept the front step every single morning and barked at the mail van until it left.";
    expect(trimWorn(blurb, ["gave way to"], ["came and went"])).toBe(
      "Visitors came and went at the door all through March and April. " +
        "Biscuit kept the front step every single morning and barked at the mail van until it left.",
    );
  });

  it("are not trimmed to a single short sentence", () => {
    const blurb = "Winter gave way to spring. Familiar corridors brought a steady mix of visitors and quiet hallway stops.";
    expect(MIN_TRIMMED_WORDS).toBeGreaterThanOrEqual(20);
    expect(trimWorn(blurb, ["gave way to"], [])).toBeNull();
  });

  it("can be trimmed only to something that still reads as an introduction", () => {
    expect(withoutWornSentences("Winter gave way to spring. Snow, then grass.", ["gave way to"])).toBeNull();
    expect(withoutWornSentences("Nothing worn here at all, just a lawn.", [])).toBe(
      "Nothing worn here at all, just a lawn.",
    );
  });
});

describe("an introduction that repeats another chapter's words", () => {
  const book = {
    chapters: [
      {
        n: 1,
        dates: "March 2019",
        photos: 5,
        title: "Rooms and Lawns",
        opening: "Biscuit had the run of the house. Visitors came and went, but the routine stayed the same.",
      },
      { n: 2, dates: "May 2019", photos: 5 },
    ],
  };
  const second = { ...chapter, chapterNumber: 2, book };

  it("names the shared run of four or more words and asks once more", async () => {
    const echo = draftOf({
      blurb: "Snow piled up by the door. People came and went, but the routine stayed the same all spring.",
    });
    const check = checkDraft(echo, second);
    expect(check.stale).toContain("came and went, but the routine stayed the same");
    const generateStory = vi.fn().mockResolvedValueOnce(echo).mockResolvedValueOnce(draftOf());
    await generateCheckedStory({ generateStory }, second);
    expect(generateStory.mock.calls[1]![2].stale).toContain("came and went, but the routine stayed the same");
  });

  it("leaves an introduction with only a few words in common alone", () => {
    expect(checkDraft(draftOf({ blurb: "Biscuit had a long spring on the lawn." }), second).stale).toEqual([]);
  });

  it("asks again when the angle is another chapter's", () => {
    const angled = { ...second, book: { chapters: [{ ...book.chapters[0]!, angle: "visitors" }, book.chapters[1]!] } };
    expect(checkDraft(draftOf({ angle: "Visitors" }), angled).angleRepeat).toBe("visitors");
    expect(checkDraft(draftOf({ angle: "deep snow" }), angled).angleRepeat).toBeNull();
  });

  it("counts an angle sharing its main word as the same angle", () => {
    const angled = { ...second, book: { chapters: [{ ...book.chapters[0]!, angle: "visitors and snow" }, book.chapters[1]!] } };
    expect(checkDraft(draftOf({ angle: "guests at the door" }), angled).angleRepeat).toBe("visitors and snow");
    expect(checkDraft(draftOf({ angle: "deep snow" }), angled).angleRepeat).toBe("visitors and snow");
    expect(checkDraft(draftOf({ angle: "the long hallway" }), angled).angleRepeat).toBeNull();
  });
});

describe("filler another chapter already has", () => {
  const book = {
    chapters: [
      { n: 1, dates: "March 2019", photos: 5, opening: "Biscuit spent these months on the lawn, nose to the grass." },
      { n: 2, dates: "May 2019", photos: 5 },
    ],
  };
  const second = { ...chapter, chapterNumber: 2, book };
  const again = draftOf({ blurb: "Biscuit spent these months in the hallways. The mail van came every day at noon." });

  it("is a repeat the book would print, and goes as the seasons do", () => {
    const check = checkDraft(again, second);
    expect(check.stale).toContain("spent these months");
    expect(check.stock).toEqual([]);
  });

  it("is tolerated when no other chapter has it", () => {
    const check = checkDraft(again, chapter);
    expect(check.stale).toEqual([]);
    expect(check.stock).toEqual(["spent these months"]);
  });
});

describe("a closing line", () => {
  it("is never filler: the design prints its own instead", () => {
    const last = { ...chapter, chapterNumber: 5, chapterCount: 5 };
    expect(
      checkDraft(draftOf({ closingLine: "Always right beside whoever happened to be there." }), last).draft,
    ).not.toHaveProperty("closingLine");
    expect(checkDraft(draftOf({ closingLine: "Still first to the door." }), last).draft.closingLine).toBe(
      "Still first to the door.",
    );
  });
});

describe("two angles that are one", () => {
  it("share a main word, the words for people taken as one", () => {
    expect(anglesShare("visitors", "company in the kitchen")).toBe(true);
    expect(anglesShare("crowds", "friends")).toBe(true);
    expect(anglesShare("snow", "deep snow")).toBe(true);
    expect(anglesShare("hallways", "the long hallway")).toBe(true);
  });

  it("do not share a word as small as days or first", () => {
    expect(anglesShare("first days", "the hallway")).toBe(false);
    expect(anglesShare("snow days", "lawn days")).toBe(false);
  });
});

describe("another animal the writer saw", () => {
  it("is asked about again when the introduction does not say so", async () => {
    const missed = draftOf({ otherAnimal: true });
    expect(checkDraft(missed, chapter).missedOtherAnimal).toBe(true);
    const generateStory = vi.fn().mockResolvedValueOnce(missed).mockResolvedValueOnce(
      draftOf({ otherAnimal: true, blurb: "A second dog turned up in March, and the lawn was never quiet again." }),
    );
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(generateStory.mock.calls[1]![2].missedOtherAnimal).toBe(true);
    expect(draft.blurb).toContain("second dog");
  });

  it("is not asked about when the introduction says so, or when there is none", () => {
    expect(checkDraft(draftOf({ otherAnimal: true, blurb: "The two of them shared the rug." }), chapter).missedOtherAnimal).toBe(false);
    expect(checkDraft(draftOf({ otherAnimal: false }), chapter).missedOtherAnimal).toBe(false);
  });
});

describe("a caption that would fit any page of any book", () => {
  it("is dropped", () => {
    for (const line of ["Another look right by the lawn", "Sitting pretty on the grass", "Taking a quick break"]) {
      const { draft } = checkDraft(draftOf({}, [line]), chapter);
      expect(draft.pages![0], line).not.toHaveProperty("caption");
    }
  });
});


describe("titles that start on the same word", () => {
  it("are asked for once more", () => {
    const book = { chapters: [{ n: 1, dates: "x", photos: 5, title: "Always in the Middle" }, { n: 2, dates: "y", photos: 5 }] };
    const second = { ...chapter, chapterNumber: 2, book };
    expect(checkDraft(draftOf({ title: "Always Down the Hall" }), second).titleShapeEcho).toBe("Always in the Middle");
    expect(checkDraft(draftOf({ title: "The Middle of Things" }), second).titleShapeEcho).toBeNull();
  });
});

describe("words longer than a page holds", () => {
  // Three sentences, 46 words, past what every theme's opener holds whole.
  const LONG =
    "Thunderstorms rattled the windows through midsummer, so Biscuit supervised every delivery and patrolled the hedges twice daily. Afternoons belonged to riverbanks and picnics, and evenings ended with muddy paws and enormous yawns beside everybody. The sprinklers, the neighbours and the delivery vans were all inspected again before bed.";
  const ONE_SENTENCE =
    "Thunderstorms rattled the windows through midsummer while Biscuit supervised every delivery, inspected the sprinklers, patrolled the hedges twice daily, investigated the riverbanks, approved the picnics, and ended every single evening with muddy paws, enormous yawns and extremely important naps beside absolutely everybody in the whole household.";

  it("keeps an introduction within the limit as written", () => {
    expect(withinLength(draftOf().blurb)).toBe(draftOf().blurb);
  });

  it("takes the last sentence off an introduction too long for the page, without asking again", async () => {
    expect(LONG.length).toBeGreaterThan(MAX_BLURB_LENGTH);
    const generateStory = vi.fn().mockResolvedValue(draftOf({ blurb: LONG }));
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(generateStory).toHaveBeenCalledTimes(1);
    expect(draft.blurb.length).toBeLessThanOrEqual(MAX_BLURB_LENGTH);
    expect(LONG.startsWith(draft.blurb)).toBe(true);
    expect(draft.blurb.endsWith("beside everybody.")).toBe(true);
  });

  it("asks once more, saying why, when no sentence can go", async () => {
    expect(ONE_SENTENCE.length).toBeGreaterThan(MAX_BLURB_LENGTH);
    expect(withinLength(ONE_SENTENCE)).toBeNull();
    const generateStory = vi.fn().mockResolvedValueOnce(draftOf({ blurb: ONE_SENTENCE })).mockResolvedValueOnce(draftOf());
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(generateStory).toHaveBeenCalledTimes(2);
    expect(generateStory.mock.calls[1]![2].tooLong).toBe(true);
    expect(draft.blurb).toBe(draftOf().blurb);
  });

  it("keeps the longer one rather than nothing when asked twice", async () => {
    const generateStory = vi.fn().mockResolvedValue(draftOf({ blurb: ONE_SENTENCE }));
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(generateStory).toHaveBeenCalledTimes(2);
    expect(draft.blurb).toBe(ONE_SENTENCE);
  });

  it("asks once more for a title longer than the openers hold", async () => {
    const title = "Thunderstorms, Sprinklers and Extraordinarily Muddy Footpaths";
    expect(title.length).toBeGreaterThan(MAX_TITLE_LENGTH);
    expect(checkDraft(draftOf({ title }), chapter).tooLong).toBe(true);
    expect(checkDraft(draftOf(), chapter).tooLong).toBe(false);
    const generateStory = vi.fn().mockResolvedValueOnce(draftOf({ title })).mockResolvedValueOnce(draftOf());
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(generateStory).toHaveBeenCalledTimes(2);
    expect(draft.title).toBe("Mud Up to the Elbows");
  });
});

describe("a caption longer than a caption holds", () => {
  it("is dropped whole, never printed cut short", () => {
    const long = "Investigating the neighbourhood sprinklers before breakfast, thoroughly soaked and extraordinarily pleased about it all, again";
    expect(long.length).toBeGreaterThan(MAX_CAPTION_LENGTH);
    const check = checkDraft(draftOf({}, [long, "Asleep by the door"]), chapter);
    expect(check.droppedCaptions).toBe(1);
    expect(check.draft.pages?.map((page) => page.caption)).toEqual([undefined, "Asleep by the door"]);
  });
});

describe("what one real book repeated (the Felix album)", () => {
  const book = (openings: string[]) => ({
    ...chapter,
    chapterNumber: openings.length + 1,
    book: {
      chapters: openings.map((opening, index) => ({ n: index + 1, dates: "2018", photos: 6, title: `Title ${index + 1}`, opening })),
    },
  });

  it("hears the same sentence shape in a second chapter, and asks again when the rest would not stand", () => {
    const earlier = "Snow piled up against the porch for most of the month. Biscuit took every drift as an invitation to dig.";
    const blurb =
      "The car was packed and the map was out for a week of motels and diners. Biscuit took every new town at a trot and slept between them on the back seat.";
    const check = checkDraft(draftOf({ blurb }), book([earlier]));
    expect(check.stale).toContain("Biscuit took");
    // What is left is one fifteen-word sentence: too little to print alone.
    expect(check.trimmed).toBeNull();
  });

  it("finds the frame however the nouns change", () => {
    expect(lines.echoedFrames("Felix took every mile in stride.", ["Rain all week. Felix took every puddle head on."])).toEqual(["Felix took"]);
    expect(lines.echoedFrames("Felix traded the woods for the shore.", ["Felix traded long routes for open fields."])).toEqual(["Felix traded"]);
    expect(lines.echoedFrames("Felix logged a week of miles.", ["Felix traded long routes for open fields."])).toEqual([]);
    // "The" and "a" need a third word before two sentences are one shape.
    expect(lines.echoedFrames("The truck stayed home.", ["The thaw came late."])).toEqual([]);
  });

  it("does not let the calendar be the one doing things", () => {
    for (const blurb of [
      "November brought wide timberlands and rocky overlooks.",
      "Cooler weeks brought thin layers of frost across the pastures.",
      "August days meant heading out toward the water.",
      "Cold weather settled over the fields and quiet streets.",
      "Every weekend meant heading out through the tall pines.",
      "Every afternoon meant checking out whatever lived past the wire.",
    ]) {
      expect(checkDraft(draftOf({ blurb: `${blurb} Biscuit was out in all of it, nose down and tail up, every single morning of it.` }), chapter).stale.length, blurb).toBeGreaterThan(0);
    }
  });

  it("drops a caption that guesses the day was long", () => {
    const check = checkDraft(draftOf({}, ["Resting close by after a long day", "Nose deep in the snowbank", "Resting on the rocks after a long stretch", "Resting nearby"]), chapter);
    expect(check.draft.pages?.map((page) => page.caption)).toEqual([undefined, "Nose deep in the snowbank", undefined, undefined]);
  });

  it("asks once more for a title that is only a span of time, and says why", async () => {
    const flat = draftOf({ title: "Through the Cold Months" });
    const generateStory = vi.fn().mockResolvedValueOnce(flat).mockResolvedValueOnce(draftOf());
    const draft = await generateCheckedStory({ generateStory }, chapter);
    expect(generateStory).toHaveBeenCalledTimes(2);
    expect(generateStory.mock.calls[1]![2]).toMatchObject({ flatTitle: true });
    expect(draft.title).toBe("Mud Up to the Elbows");
    for (const title of ["First Months Around", "Quiet Weeks Indoors", "Floor Level Routine", "Through Gila County Trails", "Outdoors All Year Round"]) {
      expect(checkDraft(draftOf({ title }), chapter).titleFlat, title).toBe(true);
    }
    for (const title of ["Mud Up to the Elbows", "Front Seat Miles", "A Cousin Called Chester"]) {
      expect(checkDraft(draftOf({ title }), chapter).titleFlat, title).toBe(false);
    }
  });
});

describe("em dashes in the writer's lines", () => {
  it("never prints one, and keeps a date range's en dash", async () => {
    const { withoutEmDashes } = await import("@/lib/story/guard");
    expect(withoutEmDashes("Biscuit loved the beach — every single wave")).toBe("Biscuit loved the beach, every single wave");
    expect(withoutEmDashes("Mud—then a bath")).toBe("Mud, then a bath");
    expect(withoutEmDashes("Home at last —")).toBe("Home at last");
    expect(withoutEmDashes("Naps — lots of them — in the sun.")).toBe("Naps, lots of them, in the sun.");
    expect(withoutEmDashes("The garden — .")).toBe("The garden.");
    expect(withoutEmDashes("2017–2019")).toBe("2017–2019");
  });
});
