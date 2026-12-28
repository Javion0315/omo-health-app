import { breedName } from "./translation";
// Whole phrases only. Never discard negation, uncertainty or an unfamiliar qualifier.
const terms = new Map(
  Object.entries({
    嘔吐: "Vomiting",
    吐: "Vomiting",
    吐了: "Vomited",
    沒有嘔吐: "No vomiting",
    未嘔吐: "No vomiting",
    疑似嘔吐: "Possible vomiting",
    腹瀉: "Diarrhea",
    拉肚子: "Diarrhea",
    軟便: "Soft stool",
    便秘: "Constipation",
    咳嗽: "Cough",
    打噴嚏: "Sneezing",
    食慾下降: "Reduced appetite",
    食慾不振: "Poor appetite",
    食慾正常: "Normal appetite",
    精神不佳: "Low energy",
    精神正常: "Normal energy",
    發燒: "Fever",
    體重: "Weight",
    體溫: "Temperature",
    正常: "Normal",
    破皮: "Broken skin",
    屁屁破皮: "Broken skin on the bottom",
    耳朵破皮: "Broken skin on the ear",
    初診: "First visit",
    回診: "Follow-up visit",
    急診: "Emergency visit",
    健檢: "Checkup",
    健康檢查: "Checkup",
    疫苗: "Vaccine",
    疫苗接種: "Vaccination",
    接種疫苗: "Vaccination",
    施打疫苗: "Vaccination",
    打疫苗: "Vaccination",
    結紮: "Spay/neuter surgery",
    抽血: "Blood draw",
    血檢: "Blood tests",
    驗血: "Blood tests",
    血液檢查: "Blood tests",
    超音波: "Ultrasound",
    尿檢: "Urinalysis",
    糞便檢查: "Fecal examination",
    打針: "Injection",
    點滴: "Fluid therapy",
    打點滴: "Fluid therapy",
    輸液: "Fluid therapy",
    止吐針: "Antiemetic injection",
    止吐藥: "Antiemetic medication",
    阿莫西林: "Amoxicillin",
    肌酸酐: "Creatinine",
    白血球: "White blood cells",
    血糖: "Blood glucose",
    參考值: "Reference value",
    參考範圍: "Reference range",
    口服: "Oral",
    毫克: "mg",
    毫升: "mL",
    每日兩次: "Twice daily",
    每日一次: "Once daily",
    觀察: "Observation",
    梳毛: "Brushing",
    多梳毛: "More frequent brushing",
    加強梳毛: "More frequent brushing",
    益生菌: "Probiotics",
    給予益生菌: "Administration of probiotics",
    補充益生菌: "Probiotic supplementation",
    持續觀察: "Continued monitoring",
    回家觀察: "Monitoring at home",
    飼料: "Pet food",
    乾飼料: "Dry food",
    乾糧: "Dry food",
    罐頭: "Canned food",
    未消化的食物: "Undigested food",
    未消化的飼料: "Undigested pet food",
    液體: "Liquid",
    白色泡沫: "White foam",
    毛球: "Hairball",
    可見食物顆粒: "Visible food particles",
    未記錄: "Not recorded",
    未確認: "Unconfirmed",
    不確定: "Uncertain",
    無: "None",
    其他: "Other",
    未知: "Unknown",
    未公開: "Not shared",
    腸胃處方: "Gastrointestinal prescription (type unspecified)",
    腸胃處方飼料: "Gastrointestinal prescription diet",
    腸胃處方糧: "Gastrointestinal prescription diet",
    處方飼料: "Prescription diet",
    處方糧: "Prescription diet",
    疑似可見飼料顆粒或食物塊: "Possible kibble or food pieces",
    外觀接近白色泡沫: "Appearance resembles white foam",
    外觀接近黃色液體: "Appearance resembles yellow liquid",
    疑似有聚集的毛髮: "Possible clumps of hair",
  }),
);
const numbers = new Map(
  Array.from("零一二三四五六七八九十", (c, i) => [c, String(i)]),
);
function number(v: string) {
  return v === "兩" ? "2" : (numbers.get(v) ?? v);
}
const units = new Map(
  Object.entries({
    天: "day",
    日: "day",
    週: "week",
    周: "week",
    個月: "month",
    月: "month",
    小時: "hour",
  }),
);
function phrase(s: string): string | undefined {
  if (!/\p{Script=Han}/u.test(s)) return s;
  if (terms.has(s)) return terms.get(s);
  const change = s.match(
    /^(?:改為|換成|改吃|改用|更換為)(腸胃處方(?:飼料|糧)?|處方飼料|處方糧)$/,
  );
  if (change) return "Switched to a " + terms.get(change[1]!)!.toLowerCase();
  const duration = s.match(
    /^(持續觀察|觀察|回家觀察)\s*(\d+|[一二兩三四五六七八九十])(?:\s*(?:至|到|~|～|–|-)\s*(\d+|[一二兩三四五六七八九十]))?\s*(天|日|週|周|個月|月|小時)$/,
  );
  if (duration) {
    const n =
      number(duration[2]!) + (duration[3] ? "–" + number(duration[3]) : "");
    return (
      terms.get(duration[1]!) +
      " for " +
      n +
      " " +
      units.get(duration[4]!) +
      (n === "1" ? "" : "s")
    );
  }
  const count = s.match(
    /^(嘔吐|吐|咳嗽|腹瀉|打噴嚏)了?\s*(\d+|[一二兩三四五六七八九十])\s*次$/,
  );
  if (count) return terms.get(count[1]!) + " × " + number(count[2]!);
  const vaccine = s.match(
    /^(?:第([一二三四五六七八九十\d]+)劑)?([三四五七八十34578])合一(?:疫苗)?$/,
  );
  if (vaccine && (!vaccine[1] || /^\d+$/.test(number(vaccine[1]))))
    return (
      number(vaccine[2]!) +
      "-in-1 vaccine" +
      (vaccine[1] ? ", dose " + number(vaccine[1]) : "")
    );
  const measurement = s.match(
    /^(體重|體溫)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*(公斤|公克|kg|g|lb|°C|℃|度)?$/i,
  );
  if (measurement) {
    const unit = measurement[3]
      ?.replace("公斤", "kg")
      .replace("公克", "g")
      .replace("℃", "°C");
    return (
      terms.get(measurement[1]!) +
      " " +
      measurement[2] +
      (unit ? " " + (unit === "度" ? "degrees" : unit) : "")
    );
  }
  return;
}
function clinic(s: string) {
  const m = s.match(
    /^(.{1,64}?)(動物醫院|獸醫院|寵物醫院|獸醫診所|動物診所|醫院|診所)$/,
  );
  if (!m) return;
  const kind = m[2]!.endsWith("診所") ? "Clinic" : "Hospital";
  return (m[2]!.length > 2 ? "Veterinary " : "") + kind + " (" + s + ")";
}
function clause(text: string, facility?: string) {
  const single = phrase(text);
  if (single) return single;
  if (/(?:沒有|無|未|不|否認|懷疑|可能|似乎|疑似|尚未|暫停|取消)\s/.test(text))
    return;
  const cleaned = facility
    ? text
        .replace("(" + facility + ")", " " + facility + " ")
        .replace("（" + facility + "）", " " + facility + " ")
    : text;
  const parts = cleaned.trim().split(/\s+/);
  const result: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const token = parts[i]!;
    if (facility && token === facility) {
      const name = clinic(token);
      if (!name) return;
      result.push(name);
      continue;
    }
    if (/^(體重|體溫)$/.test(token) && /^\d/.test(parts[i + 1] ?? "")) {
      const value = phrase(token + parts[++i]);
      if (!value) return;
      result.push(value);
      continue;
    }
    if (
      !/\p{Script=Han}/u.test(token) &&
      !/^(\d{4}[./-]\d{1,2}[./-]\d{1,2}|\d{1,2}:\d{2}|\d+(\.\d+)?\s*(kg|lb|g|°C)|kg|lb|g|°C)$/i.test(
        token,
      )
    )
      return;
    const value = phrase(token);
    if (!value) return;
    result.push(value);
  }
  return result.join(" ");
}
export type Translate = (
  field: string,
  text: string,
  facility?: string,
) => string;
export const reportEnglish: Translate = (field, raw, facility) => {
  if (!/\p{Script=Han}/u.test(raw)) return raw;
  const text = raw
    .trim()
    .replace(/[\u200b\ufeff]/g, "")
    .replace(/(觀察)\s*[ㄧ壹—－]\s*(?=至|到)/g, "$1一")
    .replace(/([至到])\s*[貳贰](?=個月|天|週)/g, "$1二");
  const original = "Original (untranslated): " + raw;
  if (field === "breed") return breedName(text) ?? original;
  if (field === "clinicName") return clinic(text) ?? original;
  if (
    ["veterinarianName", "city", "country", "allergies", "foodName"].includes(
      field,
    )
  )
    return original;
  const ai = text.match(/^AI 外觀推測（未確認）(?: 區域 ([1-9]))? · (.+)$/);
  if (ai) {
    const desc = phrase(ai[2]!.replace(/。$/, ""));
    return desc
      ? "AI appearance estimate (unverified)" +
          (ai[1] ? " · Tile " + ai[1] : "") +
          " · " +
          desc
      : original;
  }
  const pieces = text
    .replace(/(處方(?:糧|飼料)?)\s*(?=(?:持續|回家)?觀察)/g, "$1，")
    .split(/([，,、。；;\n]+)/);
  const output: string[] = [];
  for (const [i, part] of pieces.entries()) {
    if (i % 2) {
      output.push(
        part
          .replaceAll(",", ", ")
          .replaceAll("，", ", ")
          .replaceAll("、", ", ")
          .replaceAll("。", ". ")
          .replaceAll("；", "; "),
      );
      continue;
    }
    if (!part.trim()) {
      output.push(part);
      continue;
    }
    const translated = clause(part.trim(), facility);
    if (!translated) return original;
    output.push(translated);
  }
  return output.join("").trim();
};
