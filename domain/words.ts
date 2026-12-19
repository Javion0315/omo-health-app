import { options, wall, type EventRow, type FileRow, type Pet } from "./model";
const words: Record<string, string> = {
  copied: "已複製|Copied",
  home: "健康總覽|Overview",
  records: "健康日誌|Health log",
  medical: "就醫紀錄|Vet visits",
  timeline: "健康時間軸|Timeline",
  vet: "就醫摘要|Vet summary",
  settings: "檔案與設定|Profile & settings",
  add: "新增紀錄|Add record",
  save: "儲存|Save",
  cancel: "取消|Cancel",
  delete: "刪除|Delete",
  edit: "編輯|Edit",
  saved: "已儲存|Saved",
  deleted: "已刪除|Deleted",
  sure: "確定刪除此紀錄及其附件？|Delete this record and its attachments?",
  empty: "還沒有符合的紀錄|No matching records",
  invalid:
    "請檢查必填欄位、時間、數值或資料格式。|Check required fields, time, values or file format.",
  limit:
    "超過檔案大小、數量或儲存上限。|File size, count or storage limit exceeded.",
  format:
    "不支援此檔案或格式不符。HEIC 請先轉成 JPEG。|Unsupported or mismatched file. Convert HEIC to JPEG first.",
  stale:
    "其他分頁已更新資料，請先複製變更再重新整理。|Another tab changed data. Copy edits before reloading.",
  error:
    "操作失敗，請檢查瀏覽器儲存權限或剩餘空間。|Operation failed. Check browser permissions and free space.",
  name: "名字|Name",
  breed: "品種|Breed",
  sex: "性別|Sex",
  female: "母貓|Female",
  male: "公貓|Male",
  neuteredStatus: "已絕育|Neutered",
  yes: "是|Yes",
  no: "否|No",
  birthDate: "出生日期|Born",
  allergies: "已知過敏|Known allergies",
  medicalHistory: "過往病史|Medical history",
  category: "紀錄類別|Category",
  occurredAt: "發生時間|Event time",
  timezone: "時區|Time zone",
  notes: "補充觀察|Notes",
  symptom: "症狀|Symptoms",
  feeding: "飲食|Feeding",
  hydration: "飲水|Water",
  elimination: "排泄|Elimination",
  weight: "體重|Weight",
  medication: "用藥|Medication",
  behavior: "行為|Behavior",
  medical_visit: "就醫|Vet visit",
  other: "其他|Other",
  symptomType: "症狀類型|Symptom",
  vomit: "嘔吐|Vomiting",
  movement: "抖動或異常動作|Shaking or unusual movement",
  diarrhea: "腹瀉|Diarrhea",
  appetiteLoss: "食慾下降|Reduced appetite",
  cough: "咳嗽|Cough",
  sneeze: "打噴嚏|Sneezing",
  count: "次數|Count",
  appearance: "外觀|Appearance",
  context: "發生情境|Context",
  meal: "與進食的關係|Meal timing",
  before: "餐前|Before",
  after: "餐後|After",
  unrelated: "無關|Unrelated",
  durationSeconds: "持續秒數|Duration (s)",
  bodyPart: "身體部位|Body part",
  response: "對呼喚有反應|Responded to voice",
  foodName: "食物名稱|Food",
  foodType: "食物類型|Food type",
  wet: "濕食|Wet",
  dry: "乾糧|Dry",
  amount: "攝取量|Intake",
  unit: "單位|Unit",
  waterUnit: "飲水單位|Water unit",
  foodUnit: "食物單位|Food unit",
  can: "罐|Can",
  appetite: "食慾變化|Appetite change",
  method: "測量方式|Method",
  measured: "實測|Measured",
  estimated: "估計|Estimated",
  kind: "排泄類型|Type",
  urine: "排尿|Urine",
  stool: "排便|Stool",
  weightValue: "體重|Weight",
  drug: "藥物名稱|Drug",
  dose: "劑量|Dose",
  doseUnit: "劑量單位|Dose unit",
  tablet: "錠|Tablet",
  drop: "滴|Drop",
  route: "給藥方式|Route",
  oral: "口服|Oral",
  topical: "外用|Topical",
  injection: "注射|Injection",
  observed: "用藥後觀察|Observed response",
  suspected: "疑似不良反應（未確認）|Suspected reaction (unconfirmed)",
  activity: "活動力|Activity",
  sleep: "睡眠|Sleep",
  unusual: "異常行為|Unusual behavior",
  clinicName: "醫療院所|Clinic",
  country: "國家|Country",
  city: "城市|City",
  veterinarianName: "獸醫師|Veterinarian",
  visitType: "就醫類型|Visit type",
  routine: "門診|Routine",
  emergency: "急診|Emergency",
  follow: "回診|Follow-up",
  reason: "就醫原因|Reason",
  veterinaryAssessment:
    "飼主轉述獸醫師評估|Vet assessment as reported by caregiver",
  examinations: "檢查項目|Examinations",
  treatments: "治療處置|Treatments",
  prescriptions: "藥物處方|Prescriptions",
  cost: "費用|Cost",
  currency: "幣別|Currency",
  followUpAt: "下次回診日期|Next visit",
  careInstructions: "返家照護建議|Home instructions",
  relatedEventIds: "關聯事件|Related records",
  documentType: "文件類別|Document type",
  receipt: "收據|Receipt",
  prescription: "處方箋|Prescription",
  blood: "血液檢查|Blood test",
  urinalysis: "尿液檢查|Urinalysis",
  xray: "X 光|X-ray",
  ultrasound: "超音波|Ultrasound",
  vaccine: "疫苗紀錄|Vaccination",
  clinical: "病歷|Clinical notes",
  discharge: "出院指示|Discharge",
  surgery: "手術紀錄|Surgical record",
  referral: "轉診文件|Referral",
  profile: "貓咪檔案|Patient profile",
  concerns: "本次關注事項|Selected concerns",
  symptoms: "症狀歷程|Symptom history",
  visits: "過往就醫|Previous visits",
  meds: "用藥歷程|Medication history",
  measure: "日常觀察與測量|Daily observations & measurements",
  docs: "原始附件索引|Supporting documents",
  sources: "來源事件|Source events",
  source:
    "飼主紀錄，未經獸醫師驗證。自由文字保留原文，未經翻譯。|Caregiver report, not verified by a veterinarian. Free text is untranslated.",
  unknown: "未記錄|Not recorded",
  privacy:
    "本版本為產品展示用途。資料儲存於目前使用的瀏覽器，尚未提供正式醫療資料加密、帳號授權及跨裝置同步。請勿輸入真實個人敏感資訊或醫療文件。|Demo only. Records stay in this browser without application encryption, account access control or device sync. Do not enter sensitive information or real medical documents.",
  safety:
    "本產品僅供健康觀察、紀錄整理及就醫溝通使用，不提供醫療診斷、處方或治療建議，亦不能取代獸醫師。若貓咪出現緊急症狀，應優先尋求獸醫協助，不應為了使用本產品而延誤就醫。|For observation and communication only. No diagnosis, prescriptions or treatment advice. This does not replace a veterinarian. In an emergency, seek veterinary care without delay.",
};
export type Lang = "zh-TW" | "en" | "both";
export function label(k: string, l: Lang) {
  const v = words[k];
  return v
    ? l === "both"
      ? v.replace("|", " / ")
      : v.split("|")[l === "en" ? 1 : 0]!
    : k;
}
export function title(e: EventRow, l: Lang) {
  const t = (k: string) => label(k, l);
  switch (e.category) {
    case "symptom":
      return t(e.details.symptomType);
    case "medical_visit":
      return (
        e.details.clinicName +
        " · " +
        (e.details.visitType ? t(e.details.visitType) : t("medical_visit"))
      );
    case "weight":
      return t("weight") + " · " + e.details.weightValue + " " + e.details.unit;
    case "medication":
      return e.details.drug || t("medication");
    case "feeding":
      return e.details.foodName || t("feeding");
    case "elimination":
      return t(e.details.kind || "elimination");
    default:
      return t(e.category);
  }
}
export function report(p: Pet, rows: EventRow[], files: FileRow[], l: Lang) {
  const t = (k: string) => label(k, l);
  function lines(obj: Record<string, unknown>) {
    return Object.entries(obj)
      .filter(([, v]) => v !== undefined && String(v))
      .map(
        ([k, v]) =>
          t(k) +
          " — " +
          (Object.hasOwn(options, k)
            ? t(String(v))
            : k === "cost" && typeof v === "number" && obj.currency
              ? new Intl.NumberFormat(l === "en" ? "en" : "zh-TW", {
                  style: "currency",
                  currency: String(obj.currency),
                  maximumFractionDigits: 12,
                }).format(v)
              : typeof v === "number"
                ? new Intl.NumberFormat(l === "en" ? "en" : "zh-TW", {
                    maximumFractionDigits: 12,
                  }).format(v)
                : String(v)),
      )
      .join("\n");
  }
  const { name, breed, sex, birthDate, neuteredStatus, medicalHistory } = p;
  const ref = (e: EventRow) =>
    "[" +
    (rows.indexOf(e) + 1) +
    "] " +
    wall(e.occurredAt, e.timezone).replace("T", " ") +
    " " +
    e.timezone;
  const events = (key: string, types: string[]) => [
    t(key),
    rows
      .filter((e) => types.includes(e.category))
      .map(
        (e) =>
          ref(e) +
          " · " +
          t(e.category) +
          "\n" +
          lines({
            ...e.details,
            ...("relatedEventIds" in e.details
              ? {
                  relatedEventIds: e.details.relatedEventIds
                    ?.filter((id) => rows.some((r) => r.id === id))
                    .map(
                      (id) =>
                        "[" + (rows.findIndex((r) => r.id === id) + 1) + "]",
                    ),
                }
              : {}),
            notes: e.notes,
          }),
      )
      .join("\n\n") || "—",
  ];
  return [
    [
      t("profile"),
      lines({ name, breed, sex, birthDate, neuteredStatus, medicalHistory }),
    ],
    [t("allergies"), p.allergies || t("unknown")],
    [
      t("concerns"),
      rows
        .filter((e) =>
          ["symptom", "medical_visit", "other", "behavior"].includes(
            e.category,
          ),
        )
        .map(
          (e) =>
            title(e, l) +
            (e.category === "medical_visit" ? " · " + e.details.reason : ""),
        )
        .join(" / ") || "—",
    ],
    events("symptoms", ["symptom"]),
    events("visits", ["medical_visit"]),
    events("meds", ["medication"]),
    events("measure", [
      "weight",
      "feeding",
      "hydration",
      "elimination",
      "behavior",
      "other",
    ]),
    [
      t("docs"),
      rows
        .flatMap((e) =>
          files
            .filter((f) => f.eventId === e.id)
            .map(
              (f) =>
                "[" +
                (rows.indexOf(e) + 1) +
                "] " +
                t(f.documentType) +
                " · " +
                f.filename,
            ),
        )
        .join("\n") || "—",
    ],
    [t("sources"), rows.map((e) => ref(e) + " · " + e.id).join("\n")],
  ];
}
