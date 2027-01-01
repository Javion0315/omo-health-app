import { sourceDay, type EventRow } from "./model";
export type Lab = {
  name: string;
  value: string;
  unit: string;
  range: string;
  raw: string;
  uncertain?: boolean;
};
export type LabBatch = {
  date: string;
  method: string;
  sample: string;
  rows: Lab[];
};
export function emptyLab(): Lab {
  return { name: "", value: "", unit: "", range: "", raw: "" };
}
const aliases: Record<string, string> = {
  CREA: "CREA",
  CREAT: "CREA",
  CREATININE: "CREA",
  肌酸酐: "CREA",
  肌酐: "CREA",
  血尿素氮: "BUN",
  尿素氮: "BUN",
  血糖: "GLU",
  葡萄糖: "GLU",
  GLUCOSE: "GLU",
  白血球: "WBC",
  紅血球: "RBC",
  血小板: "PLT",
  血紅素: "HGB",
  白蛋白: "ALB",
  總蛋白: "TP",
  膽固醇: "CHOL",
  三酸甘油酯: "TG",
  總膽紅素: "TBIL",
  鉀: "K",
  鈉: "NA",
  氯: "CL",
  磷: "PHOS",
  鈣: "CA",
  丙胺酸轉胺酶: "ALT",
};
const known = new Set(
  "ALT AST ALP ALKP BUN UREA GLU CREA CREAT SDMA GGT TP ALB GLOB CHOL TG TBIL DBIL AMYL LIPA PHOS IP CA MG NA K CL WBC RBC HGB HCT PCV MCV MCH MCHC RDW PLT MPV PCT NEU NEUT LYM LYMPH MONO EOS BASO RETIC T4 FT4 CRP SAA CK LDH A/G BUN/CREA USG PH UPC".split(
    " ",
  ),
);
const clean = (s: string) => s.normalize("NFKC").replace(/[−–—]/g, "-").trim();
function key(s: string) {
  const name = clean(s).toUpperCase();
  return Object.hasOwn(aliases, name) ? aliases[name]! : name;
}
const num = String.raw`[<>≤≥]?[+-]?(?:\d+(?:\.\d+)?|\.\d+)`;
const valueRE = new RegExp("^" + num + "$");
const rangeRE = new RegExp(
  "^(" + num + "\\s*(?:-|~|至)\\s*" + num + "|[<>≤≥]\\s*[0-9.]+)$",
);
const unitRE =
  /^(?:%|fL|pg|g|[munpμk]?g\/(?:dL|L|mL|μL)|[μmun]?mol\/L|mEq\/L|[kμm]?[iu]+\/(?:d?L|mL)|[KMTG]\/[μu]?L|(?:x|×)?10\^?(?:3|6|9|12)\/[μu]?L|cells?\/[μu]L|mm\/h)$/i;
export function reportDay(text: string) {
  const dates = new Set<string>();
  for (const m of clean(text).matchAll(
    /(?:^|[^\d])(20\d{2}|19\d{2})[年/. -](\d{1,2})[月/. -](\d{1,2})(?!\d)/g,
  )) {
    const iso =
      m[1] + "-" + m[2]!.padStart(2, "0") + "-" + m[3]!.padStart(2, "0");
    if (validDay(iso)) dates.add(iso);
  }
  return dates.size === 1 ? [...dates][0]! : "";
}
function validDay(d: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().startsWith(d)
  );
}
export function parseLabs(text: string): Lab[] {
  const result: Lab[] = [];
  for (const raw of text.slice(0, 30000).split(/[\r\n]+/)) {
    const line = clean(raw)
      .replace(/[|:]/g, " ")
      .replace(/([\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g, "$1")
      .replace(/\s*\/\s*/g, "/")
      .replace(/\s+/g, " ")
      .trim();
    const m = line.match(
      /^([a-zA-Z/0-9]+|[\u4e00-\u9fff]+)(?:\s*\([^()]+\))?\s+(?:[HL↑↓*]\s+)?([<>≤≥]?\s*[+-]?(?:\d+(?:\.\d+)?|\.\d+))(?=\s|[a-zA-Z%μ]|$)(.*)$/,
    );
    if (!m) continue;
    const name = key(m[1]!);
    if (!known.has(name)) continue;
    const value = m[2]!.replace(/\s+/g, "");
    const tokens = m[3]!
      .trim()
      .replace(/[()[\]]/g, " ")
      .split(/\s+/)
      .filter((t) => t && !/^[HL↑↓*]$/.test(t));
    const units = tokens.filter((t) => unitRE.test(t));
    if (units.length > 1) continue;
    const unit = units[0] ?? "";
    const range = tokens.filter((t) => t !== unit).join(" ");
    if (range && !rangeRE.test(range)) continue;
    result.push({ name, value, unit, range, raw: raw.trim() });
    if (result.length === 60) break;
  }
  return result;
}
// Match by analyte, never by the row number. A missing or ambiguous second
// reading is a reason to request transcription, not to guess a decimal point.
export function reconcileLabs(first: string, second: string) {
  const left = parseLabs(first),
    right = parseLabs(second);
  const names = new Set(left.map((r) => r.name));
  return [...left, ...right.filter((r) => !names.has(r.name))].map((r) => {
    const peers = right.filter((b) => b.name === r.name);
    const b = peers[0];
    if (
      left.filter((l) => l.name === r.name).length === 1 &&
      peers.length === 1 &&
      b &&
      r.value === b.value &&
      r.unit === b.unit &&
      r.range.replaceAll(" ", "") === b.range.replaceAll(" ", "")
    )
      return r;
    return {
      ...r,
      value: "",
      uncertain: true,
      raw: [...new Set([r.raw, ...peers.map((t) => t.raw)])].join(" / "),
    };
  });
}
export function labText(batch: LabBatch) {
  const { date, sample, method, rows } = batch;
  const safe = (s: string) => s.length <= 60 && !/[|\r\n]/.test(s);
  if (
    !validDay(date) ||
    !rows.length ||
    !sample.trim() ||
    ![sample, method].every(safe)
  )
    return "";
  const lines = rows.map((r) =>
    [date, sample, r.name, r.value, r.unit, r.range, method].map((x) =>
      x.trim(),
    ),
  );
  if (
    lines.some(
      (cols) => !cols.every(safe) || !cols[2] || !valueRE.test(cols[3]!),
    )
  )
    return "";
  const out = lines.map((cols) => "Lab | " + cols.join(" | ")).join("\n");
  return out.length <= 3000 ? out : "";
}
export function labHistory(rows: EventRow[]) {
  return rows
    .flatMap((e) => {
      if (e.category !== "medical_visit" || !e.details.laboratoryResults)
        return [];
      return e.details.laboratoryResults.split("\n").flatMap((line, i) => {
        const parts = line.split("|").map((x) => x.trim());
        if (parts.length !== 8 || parts[0] !== "Lab") return [];
        const [, date, sample, name, value, unit, range, method] = parts;
        if (
          !date ||
          !validDay(date) ||
          !name ||
          !sample ||
          !value ||
          !valueRE.test(value)
        )
          return [];
        return [
          {
            date,
            sample,
            name: key(name),
            value,
            unit: unit!,
            range: range!,
            method: method!,
            clinic: e.details.clinicName,
            event: e.id,
            visit: sourceDay(e),
            id: e.id + "-" + i,
          },
        ];
      });
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}
export type Reading = ReturnType<typeof labHistory>[number];
export function difference(a: Reading, b: Reading) {
  if (
    a.name !== b.name ||
    a.sample !== b.sample ||
    a.date <= b.date ||
    !a.method ||
    !a.clinic ||
    !a.unit ||
    a.unit !== b.unit ||
    a.method !== b.method ||
    a.clinic !== b.clinic ||
    a.range.replaceAll(" ", "") !== b.range.replaceAll(" ", "") ||
    a.sample === "Other" ||
    !a.range ||
    !Number.isFinite(+a.value) ||
    !Number.isFinite(+b.value)
  )
    return "";
  const n = Number((Number(a.value) - Number(b.value)).toPrecision(10));
  return n > 0 ? "+" + n : String(n);
}
