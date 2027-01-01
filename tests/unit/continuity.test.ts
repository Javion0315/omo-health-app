import { it, expect } from "vitest";
import {
  activeCases,
  assignContinuation,
  followPhrase,
  propose,
  joinCase,
  courseLines,
} from "../../domain/continuity";
import { homeDrafts, homeEntries } from "../../domain/homeEntry";
import { blankPet, type Episode } from "../../domain/model";
const pet = { ...blankPet(), name: "Birch" };
const at = Date.parse("2026-03-12T14:00Z");
const parse = (text: string) => homeDrafts(text, "2026-03-12T14:00", "zh-TW");
const record = (text: string) => homeEntries(parse(text)[0]!, pet, "UTC")[0]!;
it("requires one unambiguous recent candidate and respects separate and closed episodes", () => {
  const v = record("吐了兩次"),
    c = record("咳嗽一次");
  const targets = activeCases([v, c], [], [], at, "UTC");
  expect(propose(parse("又一次"), targets, "UTC", "")).toBeUndefined();
  expect(propose(parse("又一次"), targets, "UTC", c.id)?.target.kind).toBe(
    "cough",
  );
  expect(activeCases([v], [], [v.id], at, "UTC")).toHaveLength(0);
  expect(activeCases([v], [], [], at + 73 * 3600000, "UTC")).toHaveLength(0);
  expect(followPhrase("可能又一次").count).toBeUndefined();
  expect(followPhrase("沒有再吐了").stopped).toBe(true);
  const eps: Episode[] = [];
  joinCase(eps, targets[0]!, [c], "topic");
  eps[0]!.status = "closed";
  expect(activeCases([v, c], eps, [], at, "UTC")).toHaveLength(0);
});
it("counts only explicit occurrences in the selected episode", () => {
  const e = record("吐了兩次");
  const eps: Episode[] = [];
  const rows = [e];
  for (const text of ["下午又一次", "晚上沒有再發生"]) {
    const d = parse(text)[0]!;
    const target = activeCases(rows, eps, [], at, "UTC")[0]!;
    assignContinuation(d, target.kind);
    const next = homeEntries(d, pet, "UTC")[0]!;
    joinCase(eps, target, [next], "vomiting");
    rows.push(next);
  }
  expect(eps).toHaveLength(1);
  expect(eps[0]!.relatedEventIds).toHaveLength(3);
  const report = courseLines(rows, eps, (k) => k, true).join(" ");
  expect(report).toContain("3 occurrences reported");
  expect(report).toContain("No further");
  expect(
    courseLines(rows.slice(0, 1), eps, (k) => k, true).join(" "),
  ).not.toContain("No further");
});

it("keeps negation and follow-up appearance together before grouping", () => {
  const stopped = parse("晚上沒有再吐了");
  expect(stopped.map((r) => r.notes)).toEqual(["晚上沒有再吐了"]);
  expect(followPhrase(stopped[0]!.notes).stopped).toBe(true);
  expect(parse("剛剛又吐了，這次是黃色液體")).toMatchObject([
    { kind: "vomit", appearance: "黃色液體" },
  ]);
  expect(followPhrase("又兩次").count).toBe(2);
  expect(followPhrase("下午又一次嗎？").count).toBeUndefined();
});
