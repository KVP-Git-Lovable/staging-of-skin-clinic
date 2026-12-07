import { describe, expect, it } from "vitest";
import { isNetworkError, same, threeWay } from "./sync";

const base = { title: "Acne", intro: "a", seo: { title: "T", description: "D" }, ideas: { x: ["1"] } };

describe("threeWay", () => {
  it("keeps a change only one side made", () => {
    const r = threeWay(base, { ...base, intro: "mine" }, { ...base, title: "Theirs" });
    expect(r.conflicts).toEqual([]);
    expect(r.merged).toMatchObject({ title: "Theirs", intro: "mine" });
  });
  it("reports a field both sides changed differently, and holds theirs in the merge", () => {
    const r = threeWay(base, { ...base, intro: "mine" }, { ...base, intro: "theirs" });
    expect(r.conflicts).toEqual(["intro"]);
    expect(r.merged.intro).toBe("theirs");
  });
  it("is no conflict when both made the same change", () => {
    expect(threeWay(base, { ...base, intro: "x" }, { ...base, intro: "x" }).conflicts).toEqual([]);
  });
  it("merges different fields inside one object", () => {
    const r = threeWay(base, { ...base, seo: { title: "M", description: "D" } }, { ...base, seo: { title: "T", description: "TD" } });
    expect(r.conflicts).toEqual([]);
    expect(r.merged.seo).toEqual({ title: "M", description: "TD" });
  });
  it("names a nested clash", () => {
    const r = threeWay(base, { ...base, seo: { title: "M", description: "D" } }, { ...base, seo: { title: "X", description: "D" } });
    expect(r.conflicts).toEqual(["seo.title"]);
  });
  it("combines idea lists from both sides", () => {
    const r = threeWay(base, { ...base, ideas: { x: ["1", "2"] } }, { ...base, ideas: { x: ["1", "3"] } });
    expect(r.conflicts).toEqual([]);
    expect((r.merged.ideas as Record<string, string[]>).x.sort()).toEqual(["1", "2", "3"]);
  });
  it("with no common copy, anything different is a conflict", () => {
    expect(threeWay(null, { a: 1 }, { a: 2 }).conflicts).toEqual(["a"]);
    expect(threeWay(null, { a: 1 }, { a: 1 }).conflicts).toEqual([]);
  });
});

describe("helpers", () => {
  it("compares content, not key order", () => expect(same({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true));
  it("tells a lost connection from a refusal", () => {
    expect(isNetworkError({ message: "Failed to fetch" })).toBe(true);
    expect(isNetworkError({ code: "42501", message: "permission denied" })).toBe(false);
  });
});
