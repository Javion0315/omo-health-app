import { suggest, abstain, type Intent } from "./suggest";
import { measurements, datePattern, noteDay } from "./diary";

export type VisitDraft = {
  date?: string;
  time?: string;
  reason?: string;
  observedSymptoms?: string;
  treatments?: string;
  clinicName?: string;
  weight?: { value: number; unit: "kg" | "lb" | "g" };
  temperatureC?: number;
};
const labels = {
  date: "就醫日期|看診日期|日期|就醫時間|時間|visit date|date|time",
  clinicName:
    "醫療院所|就醫醫院|動物醫院|醫院名稱|診所名稱|院所|醫院|診所|clinic|hospital",
  reason: "就醫原因|看診原因|主訴|原因|reason for visit|reason",
  observedSymptoms:
    "飼主觀察症狀|症狀描述|症狀|症況|觀察|symptoms?|observations?",
  treatments:
    "處理方式|治療處置|處置方式|處置|處理|治療|treatments?|care|procedure",
  weight: "體重|重量|weight|wt",
  temperatureC: "體溫|溫度|temperature|temp",
  skip: "備註|診斷|用藥|檢查結果|檢查|notes?|diagnosis|medication",
};
type Key = keyof typeof labels;
const keys = Object.keys(labels) as Key[];
const prefix = new RegExp(
  "^(?:" + Object.values(labels).join("|") + ")(?=[:\\s]|$|\\d)",
  "i",
);
const empty =
  /^(?:無資料|未記錄|不詳|未知|不確定|沒有紀錄|unknown|none|n\/a|not recorded|[-?]+)$/i;
const clockPattern =
  /(?<!\d)(凌晨|上午|早上|下午|晚上|中午|am|pm)?\s*(\d{1,2})(?::|點|時)(\d{1,2}|半)?分?\s*(am|pm)?(?!\d)/gi;
function clock(m: RegExpMatchArray) {
  const period = (m[1] || m[4] || "").toLowerCase();
  const h = Number(m[2]),
    min = m[3] === "半" ? 30 : Number(m[3] || 0);
  if (h > 23 || min > 59 || (!m[3] && m[0].includes(":")) || (period && h > 12))
    return;
  const hour = /下午|晚上|pm|中午/.test(period)
    ? (h % 12) + 12
    : period
      ? h % 12
      : h;
  return [hour, min].map((n) => String(n).padStart(2, "0")).join(":");
}
export function symptomSuggestion(reason: string, semantic?: Intent) {
  if (
    !reason ||
    reason.length > 300 ||
    abstain(reason) ||
    /\n|及|以及|同時|還有|又|、|，|,|\band\b/i.test(reason)
  )
    return;
  const hit = suggest(reason, semantic);
  return hit?.category === "symptom" ? hit.intent : undefined;
}
// Keep dose and vaccine wording as reported; do not infer a product or administration.
export function vaccineReason(text: string) {
  if (
    abstain(text) ||
    /下次|明天|預計|預約|取消|暫緩|延後|計畫|打算|建議/.test(text)
  )
    return;
  const dose = "第\\s*[一二三四五六七八九十0-9]+\\s*劑";
  const vaccine = "(?:[三四五七八十34578]合一|狂犬病)(?:疫苗|預防針)?";
  const hits = text.match(
    new RegExp(
      "(?:" +
        dose +
        "\\s*" +
        vaccine +
        "|" +
        vaccine +
        "\\s*" +
        dose +
        "|(?:施打|接種|打了?)\\s*" +
        vaccine +
        "|(?:[三四五七八十34578]合一|狂犬病)疫苗)",
      "g",
    ),
  );
  return hits?.length === 1 ? hits[0] : undefined;
}
export function parseVisitNote(raw: string) {
  const fields: VisitDraft = {};
  if (raw.length > 3000) return { fields, multiple: false, warnings: [] };
  const text = raw.normalize("NFKC").trim();
  const dates = [...text.matchAll(datePattern)];
  const clocks = [...text.matchAll(clockPattern)];
  const multiple = dates.length > 1;
  const warnings = new Set<keyof VisitDraft>();
  if (multiple || !text) return { fields, multiple, warnings: [] };
  const date = dates[0];
  if (date) {
    const day = noteDay(date);
    if (day) fields.date = day;
  }
  if (!fields.date) warnings.add("date");
  if (clocks.length === 1) {
    const hit = clocks[0]!;
    const before = text.slice(0, hit.index).trim();
    if (
      !before ||
      /(?:時間|time|就醫|看診|到院|急診|at)\s*:?\s*$/i.test(before) ||
      (date && before.endsWith(date[0]))
    )
      fields.time = clock(hit);
  }
  if (clocks.length && !fields.time) warnings.add("time");
  const weightHits: string[] = [],
    tempHits: string[] = [],
    clinics: string[] = [],
    observed: string[] = [],
    reasons: string[] = [],
    care: string[] = [],
    topics: string[] = [];
  const hasClinic = /醫院|診所|\b(?:hospital|clinic)\b/i.test(text);
  const chunks = (fields.time ? text.replace(clockPattern, " ") : text)
    .replace(datePattern, " ")
    .replace(
      /\(\s*([^()\n,;]{1,60}?(?:醫院|診所|Clinic|Hospital))\s*\)/gi,
      "\n醫療院所:$1\n",
    )
    .replace(
      /(體溫\s*[:=]?\s*\d{2}(?:\.\d+)?)\s+(?=[\p{Script=Han}A-Za-z0-9·]{1,24}(?:動物醫院|動物診所|獸醫院|寵物醫院|診所|醫院))/gu,
      "$1\n",
    )
    .replace(
      /([^\s])\s+(?=(?:體重|體溫|處理方式|症狀|醫院|治療處置|院所|weight|temperature)\s*\d)/gi,
      "$1\n",
    )
    .replace(
      /(?:^|[\s,;，。|])((?:就醫原因|症狀|處理方式|治療處置|醫療院所|院所|醫院|診所|體重|體溫|備註|診斷|clinic|hospital|weight|temperature|symptoms?|treatments?|reason|notes?)\s*:)/gi,
      "\n$1",
    )
    .split(/[\r\n\t;。|]+|(?<!\d),|,(?!\d)/);
  for (const chunk of chunks) {
    const part = chunk.trim().replace(/^(?:[•*]|-\s+)\s*/, "");
    if (!part) continue;
    const label = part.match(prefix)?.[0];
    const key =
      label &&
      keys.find((k) => new RegExp("^(?:" + labels[k] + ")$", "i").test(label));
    let v = part
      .slice(label?.length || 0)
      .replace(/^\s*[:=]?\s*/, "")
      .trim();
    if (!v || empty.test(v) || key === "skip") continue;
    // Isolate the facility before reading a compact topic and measurement.
    if (!key) {
      const facility = v.match(
        /(?:^|前往|帶去|去|到|在|至|於|回|\s)([\p{Script=Han}A-Za-z0-9·]{1,24}(?:動物醫院|動物診所|獸醫院|寵物醫院|診所|醫院))|^([A-Za-z][\w &'’-]{1,60}(?:Clinic|Hospital))\b/iu,
      );
      if (facility) {
        const name = (facility[1] || facility[2])!.replace(
          /^.*(?:前往|帶去|去了|去|到|在|至|於|回)/,
          "",
        );
        if (name && !/^(?:動物|寵物)?(?:醫院|診所)$/.test(name))
          clinics.push(name);
        v = v.replace(facility[0], " ").trim();
      }
    }
    const masses = [
      ...v.matchAll(/(?:\d+(?:\.\d+)?)\s*(?:公斤|公克|克|kg\b|lbs?\b|g\b)/gi),
    ];
    const temps = [
      ...v.matchAll(/(?:\d+(?:\.\d+)?)\s*(?:°\s*[CF]|攝氏度|度[CF]?|[CF]\b)/gi),
    ];
    // A standalone kg/lb value in a clinic note may follow an unlabelled topic.
    // Validate the entire phrase so ranges, deltas and uncertainty remain visible.
    const compact =
      !key &&
      hasClinic &&
      masses.length === 1 &&
      /(?:^|\s)\d+(?:\.\d+)?\s*(?:公斤|kg\b|lbs?\b)(?=\s|$)/i.test(v) &&
      !/吃|餵|食物|飼料|用藥|劑量|罐頭|food|ate\b|dose/i.test(v);
    if (masses.length || key === "weight") {
      if (
        compact ||
        key === "weight" ||
        (!key && (/體重|秤|weigh/i.test(v) || /^\d/.test(v))) ||
        key === "temperatureC"
      ) {
        weightHits.push(v);
        if (compact) v = v.replace(masses[0]![0], " ").trim();
      }
    }
    if (key === "temperatureC" || (temps.length && (!key || key === "weight")))
      tempHits.push(
        key === "temperatureC" &&
          /^\d{2}(?:\.\d+)?$/.test(v) &&
          Number(v) >= 20 &&
          Number(v) <= 50
          ? v + "°C"
          : v,
      );
    if (key === "clinicName") {
      clinics.push(v);
      continue;
    }
    if (key === "observedSymptoms") {
      observed.push(v);
      continue;
    }
    if (key === "reason") {
      reasons.push(v);
      continue;
    }
    if (key === "treatments") {
      care.push(v);
      continue;
    }
    if (key === "weight" || key === "temperatureC") continue;
    if (
      /^(?:處理方式|處理|處置|治療|做了|進行了|醫師|醫生|獸醫|打了|打針|抽血|照了|輸液|給予|received\b|given\b|treated\b)/i.test(
        v,
      )
    ) {
      care.push(v);
      continue;
    }
    if (
      v &&
      (/吐|咳|拉肚子|噴嚏|食慾|抓耳|軟便|腹瀉|精神差|發燒|跛|vomit|cough|sneez|diarrh/i.test(
        v,
      ) ||
        symptomSuggestion(v))
    )
      observed.push(v);
    else if (
      hasClinic &&
      v &&
      v.length <= 36 &&
      !empty.test(v) &&
      !prefix.test(v) &&
      !abstain(v) &&
      !/體重|體溫|量體|就醫|看診|醫院|診所|預約|預計|明天|下次|用藥|吃|餵|飼料|[?:()~±+\d]|weight|temp|clinic|hospital/i.test(
        v,
      )
    )
      topics.push(v);
  }
  const unique = [...new Set(clinics)];
  if (unique.length === 1 && unique[0]!.length <= 160)
    fields.clinicName = unique[0];
  else warnings.add("clinicName");
  if (observed.length) fields.observedSymptoms = observed.join("\n");
  const vaccine = vaccineReason(text);
  if (vaccine && !reasons.length) reasons.push(vaccine);
  if (
    fields.clinicName &&
    topics.length === 1 &&
    !reasons.length &&
    !observed.length
  )
    reasons.push(topics[0]!);
  if (reasons.length || observed.length)
    fields.reason = reasons.join("\n") || fields.observedSymptoms;
  else warnings.add("reason");
  if (care.length) fields.treatments = care.join("\n");
  if (weightHits.length === 1) {
    const w = weightHits[0]!.replace(/lbs\b/gi, "lb");
    const { amount, unit } = measurements(w, "weight");
    if (
      amount &&
      ["kg", "lb", "g"].includes(unit) &&
      !/(?:吃|餵|食物|飼料|用藥|mg\b|food|ate\b)/i.test(w)
    )
      fields.weight = {
        value: Number(amount),
        unit: unit as "kg" | "g" | "lb",
      };
  }
  if (weightHits.length && !fields.weight) warnings.add("weight");
  if (tempHits.length === 1) {
    const line = tempHits[0]!;
    const hits = [
      ...line.matchAll(/(\d+(?:\.\d+)?)\s*(?:°\s*C|攝氏度|度C?|C\b)/gi),
    ];
    const value = hits.length === 1 ? Number(hits[0]![1]) : NaN;
    if (
      !abstain(line) &&
      !/[約~至到降升左右±<>]|\d,\d|[+–/-]\s*\d|°?\s*F\b|華氏|around|about|\bto\b/i.test(
        line,
      ) &&
      value > 0 &&
      value <= 60
    )
      fields.temperatureC = value;
  }
  if (tempHits.length && !fields.temperatureC) warnings.add("temperatureC");
  return { fields, multiple, warnings: [...warnings] };
}
