import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ PREVIEW_BUCKET: "book-previews", supabaseAdmin: () => ({}) }));

import { ownCoverPath, shareCoverUrlForDraft } from "@/lib/share/cover-source";

const user = "11111111-1111-4111-8111-111111111111";
const book = "22222222-2222-4222-8222-222222222222";

describe("ownCoverPath", () => {
  it("accepts only the owner's own cover thumbnail", () => {
    expect(ownCoverPath({ id: book, user_id: user, cover_preview_path: `${user}/${book}/cover.jpg` })).toBe(true);
    expect(ownCoverPath({ id: book, user_id: user, cover_preview_path: `${user}/${book}/cover.webp` })).toBe(true);
  });

  it("refuses anything else in the bucket, which the service role could otherwise sign", () => {
    expect(ownCoverPath({ id: book, user_id: user, cover_preview_path: `library/${user}/${book}/x.pdf` })).toBe(false);
    expect(ownCoverPath({ id: book, user_id: user, cover_preview_path: `someone-else/${book}/cover.jpg` })).toBe(false);
    expect(ownCoverPath({ id: book, user_id: user, cover_preview_path: null })).toBe(false);
  });
});

describe("shareCoverUrlForDraft", () => {
  it("does not look anything up for an id that is not a uuid", async () => {
    await expect(shareCoverUrlForDraft("%")).resolves.toBeNull();
    await expect(shareCoverUrlForDraft(null)).resolves.toBeNull();
  });
});
