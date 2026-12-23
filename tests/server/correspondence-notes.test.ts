import { describe, expect, it } from "vitest";
import {
  appendRevisionNote,
  parseRevisionEntries,
} from "@/lib/correspondence-notes";

describe("correspondence revision notes helper", () => {
  it("parses legacy unprefixed notes as Revisi 1", () => {
    expect(parseRevisionEntries("revisi bab 2")).toEqual([
      { index: 1, note: "revisi bab 2" },
    ]);
    expect(parseRevisionEntries(null)).toEqual([]);
  });

  it("numbers consecutive revisions sequentially while preserving prior history", () => {
    const first = appendRevisionNote(null, "revisi bab 2");
    expect(first).toBe("[Revisi 1] revisi bab 2");

    const second = appendRevisionNote("revisi bab 2", "ttd ketua belum ada");
    expect(second).toBe(
      "[Revisi 1] revisi bab 2\n[Revisi 2] ttd ketua belum ada",
    );

    expect(parseRevisionEntries(second)).toEqual([
      { index: 1, note: "revisi bab 2" },
      { index: 2, note: "ttd ketua belum ada" },
    ]);
  });
});
