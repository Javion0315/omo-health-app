import { registerHooks } from "node:module";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { encoder } from "../infrastructure/encoder.ts";
import { nearest } from "../domain/semantic.ts";
import { suggest as original } from "./baseline.ts";
registerHooks({
  resolve(s, c, next) {
    if (s.startsWith(".") && c.parentURL?.includes("/domain/")) {
      if (s.endsWith(".json"))
        return { ...next(s, c), importAttributes: { type: "json" } };
      if (!s.endsWith(".ts")) return next(s + ".ts", c);
    }
    return next(s, c);
  },
});
const { suggest } = await import("../domain/suggest.ts");
const { drafts, clauses } = await import("../domain/diary.ts");
const { observation, uncertain } = await import("../domain/observationText.ts");
const fresh = process.argv.includes("--followup");
const gold = fs.readFileSync(
  fresh ? "evaluation/followup.tsv" : "evaluation/gold.tsv",
);
const hash = fresh
  ? "fc5491ef9db491fe73f911aaa539bae902e6cb4047af037b7cc6fe44ddaf1e73"
  : "73a4a54e3335e2ee7292a847b1513f15f633ca13db4439808d0919ec2e6a3d78";
if (createHash("sha256").update(gold).digest("hex") !== hash)
  throw Error("answer key changed");
const read = (n) => fs.readFileSync("public/semantic/v1/" + n);
const json = (n) => JSON.parse(read(n + ".json"));
const refs = json("vectors");
const embed = await encoder(
  new Uint8Array(Buffer.concat([read("part0.bin"), read("part1.bin")])),
  new Uint8Array(read("runtime.bin")).buffer,
  json("tokenizer"),
  json("tokenizer_config"),
);
const seen = {},
  rows = [],
  dev = process.argv.includes("--dev");
for (const line of gold.toString().trim().split(/\r?\n/).slice(1)) {
  const [group, label, count, sequence, zh, en] = line.split("\t");
  const i = seen[group] ?? 0;
  seen[group] = i + 1;
  const split = fresh || i % 5 ? "test" : "dev";
  if (dev && split === "test") continue;
  for (const [lang, text] of Object.entries({ zh, en })) {
    const sem = nearest(await embed(text), refs);
    const A = original(text)?.intent ?? "-",
      B = original(text, sem)?.intent ?? "-";
    const parts = drafts(clauses(text), "2026-01-01T00:00");
    const multi =
      new Set(parts.map((d) => d.kind).filter((k) => k !== "unknown")).size > 1;
    const C = multi
      ? parts.map((d) => d.kind).join(",")
      : (suggest(text, sem)?.intent ?? "-");
    const o = observation(text),
      flag = uncertain(text);
    const predictedCount = multi
      ? parts.find((p) => p.kind === "vomit")?.count
      : C === "vomit" && !o.ambiguous
        ? String(o.total ?? "")
        : "";
    const predictedSequence =
      C === "vomit" && !o.ambiguous
        ? o.phases
            .map(
              (p) =>
                p.count +
                ({ food: "F", undigested: "F", liquid: "L" }[p.content] ?? "?"),
            )
            .join("")
        : "";
    const conflict = !!o.difference && C === "vomit" && !o.ambiguous;
    const correct =
      label === "!"
        ? conflict
        : label === "?"
          ? flag && C === "-"
          : label === C;
    rows.push({
      split,
      group,
      lang,
      text,
      label,
      count,
      sequence,
      A,
      B,
      semantic: sem ?? "-",
      C,
      flag,
      conflict,
      predictedCount: predictedCount ?? "",
      predictedSequence,
      correct,
    });
  }
}
function report(r) {
  function pair(filter, test) {
    const subset = r.filter(filter);
    return [subset.filter(test).length, subset.length].join("/");
  }
  const aff = (x) => !["?", "-", "!"].includes(x.label);
  return {
    n: r.length,
    ...Object.fromEntries(
      ["A", "B", "C"].map((k) => [k, pair(aff, (x) => x[k] === x.label)]),
    ),
    count: pair(
      (x) => x.count !== "-",
      (x) => x.count === x.predictedCount,
    ),
    order: pair(
      (x) => x.sequence !== "-",
      (x) => x.sequence === x.predictedSequence,
    ),
    ...Object.fromEntries(
      Object.keys(seen).map((g) => [
        g,
        pair(
          (x) => x.group === g,
          (x) => x.correct,
        ),
      ]),
    ),
  };
}
const summary = Object.fromEntries(
  ["all", "dev", "test", "zh", "en"].map((g) => [
    g,
    report(rows.filter((r) => g === "all" || r.split === g || r.lang === g)),
  ]),
);
console.log(summary.all, summary.test);
console.log(
  rows
    .filter((r) => !r.correct)
    .slice(0, 6)
    .map((r) => [r.text, r.C]),
);
fs.writeFileSync(
  "evaluation/" +
    (fresh ? "followup" : dev ? "development-current" : "results-current") +
    ".json",
  JSON.stringify({ summary, rows }, null, 2),
);
if (!dev)
  fs.writeFileSync(
    fresh ? "evaluation/followup.csv" : "evaluation/results-current.csv",
    "\ufeff" +
      [Object.keys(rows[0]), ...rows.map((r) => Object.values(r))]
        .map((a) =>
          a.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(","),
        )
        .join("\r\n"),
  );
