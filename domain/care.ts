import type { EventRow } from "./model";
import { abstain } from "./suggest";

export const purposes = [
  "firstVisit",
  "vaccineVisit",
  "checkup",
  "follow",
] as const;
export function purpose(text: string) {
  if (
    abstain(text) ||
    /預計|預約|打算|下次|下週|明天|安排|暫緩|取消|延後|計畫|曾經|scheduled|planned|tomorrow|next week|defer/i.test(
      text,
    )
  )
    return;
  if (
    /疫苗|預防針|第\s*[一二三四五六七八九十0-9]+\s*劑\s*(?:[三四五七八十34578]合一|狂犬病)|(?:施打|接種|打了?)\s*[三四五七八十34578]合一|vaccin(?:e|es|ation|ated)|booster shot/i.test(
      text,
    )
  )
    return "vaccineVisit";
  if (
    /初診|第一次(?:帶.{0,12}去)?(?:就醫|看診|健檢|到院)|first (?:vet )?visit|initial consultation/i.test(
      text,
    )
  )
    return "firstVisit";
  if (/健檢|健康檢查|例行檢查|體檢|check[ -]?up|wellness exam/i.test(text))
    return "checkup";
  if (/回診|複診|follow[ -]?up/i.test(text)) return "follow";
}

export function careInfo(text: string) {
  const parts = text
    .split(/[，,。；;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const safe = parts.filter(
    (s) =>
      !abstain(s) &&
      !/明天|下次|下週|之後要|餵藥前|餵藥後|餵藥時間|餵藥方式|餵藥提醒|餵藥失敗|餵藥困難|餵藥教學|預計|預約|應該|建議|需要|打算|計畫|記得|planned|tomorrow|should/i.test(
        s,
      ),
  );
  const type = safe.map(purpose).find(Boolean);
  const prescription = safe
    .filter((s) =>
      /^(?:醫(?:師|生)|獸醫)?(?:開了?藥|處方|開立|拿藥)|^(?:prescribed|prescription)\b/i.test(
        s,
      ),
    )
    .join("\n");
  const doses = safe
    .filter((s) =>
      /^(?:已經?|剛剛?|今天)?(?:餵了?藥|吃了藥|服了藥|服用[了]|給了藥)|^(?:gave medication|took medication)\b/i.test(
        s,
      ),
    )
    .join("\n");
  const medication =
    doses.includes("\n") ||
    /每天|每日|早晚|每隔|每次|多次|數次|[二兩三四五六七八九十幾]\s*次|(?:[02-9]|\d{2,})\s*次|\b(twice|daily|every|multiple|\d+ times)\b/i.test(
      doses.normalize("NFKC"),
    ) ||
    /(?:\d{1,2}[:：]\d{2}.*\d{1,2}[:：]\d{2}|回家後|隔天|隔日|次日|稍後|晚上再|later at home|next day)/i.test(
      text,
    )
      ? ""
      : doses;
  const visit =
    !!type ||
    !!prescription ||
    /就醫|看診|門診|急診|動物醫院|診所|獸醫|\b(?:clinic|hospital|vet visit)\b/i.test(
      text,
    );
  return {
    type,
    prescription,
    medication,
    visit,
    onlyMedication:
      !visit &&
      (!!medication || /^(用藥[：:]|medication:)/i.test(text.trim())) &&
      parts.length === 1,
  };
}

function concise(value?: string) {
  const s = value
    ?.trim()
    .split(/[\n。]/)[0]
    ?.trim();
  if (
    !s ||
    /^(?:其他|健康事件|就醫|未公開|未記錄|other|not shared|not recorded)(?:\s*\/.*)?$/i.test(
      s,
    )
  )
    return "";
  const chars = Array.from(s);
  return chars.length > 36 ? chars.slice(0, 35).join("") + "…" : s;
}

export function visitName(e: Extract<EventRow, { category: "medical_visit" }>) {
  const d = e.details;
  const reason = concise(d.reason);
  const key = purpose(d.reason);
  if (
    key &&
    /^(?:接種疫苗|疫苗接種|施打疫苗|打疫苗|疫苗|初診|健康檢查|健檢|回診|vaccination|first visit|checkup|follow-up)$/i.test(
      d.reason.trim(),
    )
  )
    return { key };
  if (reason) return { text: reason };
  const hint = [d.vaccination, d.treatments, e.notes]
    .map((s) => s && purpose(s))
    .find(Boolean);
  if (hint) return { key: hint };
  return {
    text:
      concise(d.observedSymptoms) || concise(d.treatments) || concise(e.notes),
  };
}

export function episodeName(items: EventRow[], fallback: string) {
  const visit = items.find((e) => e.category === "medical_visit");
  const custom = items
    .flatMap((e) =>
      e.category === "symptom" ? [concise(e.details.customSymptom)] : [],
    )
    .find(Boolean);
  if (visit) {
    const name = visitName(visit);
    if (name.key || name.text) return name;
  }
  return custom ? { text: custom } : { key: fallback };
}
