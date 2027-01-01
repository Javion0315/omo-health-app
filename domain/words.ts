import { type EventRow } from "./model";
import { visitName } from "./care";
const words: Record<string, string> = {
  cat: "貓|Cat",
  autoGroup:
    "自動整理・關聯待核對|Automatically grouped · Association unverified",
  temperatureC: "體溫（°C）|Temperature (°C)",
  customSymptom: "自訂症狀|Custom symptom",
  sameDayWeight:
    "同一隻貓當日只有一次就醫，自動帶入當天體重|Same-day weight matched to this cat’s only visit that day",
  linkedGroup: "依已連結的紀錄整理|Grouped by existing links",
  matchedGroup: "72 小時內有相符的症狀|Matching symptoms within 72 hours",
  vaccineVisit: "疫苗接種|Vaccination",
  firstVisit: "初診|First visit",
  checkup: "健康檢查|Checkup",
  singleVisit: "依就醫紀錄整理|Based on the visit record",
  visitGroup: "就醫相關紀錄|Visit records",
  ongoing: "追蹤中|Ongoing",
  improving: "改善中|Improving",
  closed: "已結束|Closed",
  course: "療程識別名稱（每次療程請用不同名稱）|Unique course name",
  frequency: "頻率|Frequency",
  period: "療程期間|Treatment period",
  medicationStatus: "給藥狀態|Administration status",
  observedSymptoms: "飼主觀察症狀|Caregiver observations",
  diagnosisStatus: "診斷狀態（飼主轉述）|Reported diagnostic status",
  confirmedDiagnosis: "飼主轉述獸醫確診|Vet-confirmed diagnosis as reported",
  suspectedDiagnosis: "疑似診斷（未確認）|Suspected diagnosis (unconfirmed)",
  laboratoryResults:
    "檢驗結果（含日期、單位與參考範圍）|Lab results (date, units and reference range)",
  imagingResults: "影像結果|Imaging results",
  vaccination: "疫苗|Vaccination",
  document: "醫療文件|Documents",
  episodes: "健康事件|Health episodes",
  full: "完整時間軸|Complete timeline",
  createSummary: "建立就醫摘要|Create veterinary summary",
  details: "補充詳細資訊|Additional details",
  discard: "放棄未儲存的變更？|Discard unsaved changes?",
  loading: "處理中…|Working…",
  reportTitle: "就醫健康摘要|Veterinary Visit Summary",
  quick: "快速問診摘要|Quick summary",
  comprehensive: "完整摘要|Comprehensive summary",
  episode: "病程摘要|Episode summary",
  recent: "近期病程|Recent clinical history",
  followup: "飼主問題與追蹤|Owner questions and follow-up",
  periodLabel: "摘要期間|Summary period",
  review:
    "本摘要依飼主紀錄及所選醫療資料整理，未經獸醫審核。診斷、檢查及用藥資訊應以獸醫與原始醫療文件為準。|Based on caregiver records and selected medical data, without veterinary review. Confirm diagnoses, tests and medications with the veterinarian and original documents.",
  detailsLabel: "給藥資訊與反應|Administration and response",
  insufficient: "資料不足|Insufficient data",
  age: "年齡|Age",
  copied: "已複製|Copied",
  home: "健康總覽|Overview",
  records: "健康日誌|Journal",
  medical: "就醫紀錄|Medical",
  timeline: "健康時間軸|Timeline",
  vet: "就醫摘要|Vet summary",
  settings: "檔案與設定|Profile & settings",
  add: "新增紀錄|Add record",
  save: "儲存|Save",
  cancel: "取消|Cancel",
  delete: "刪除|Delete",
  edit: "編輯|Edit",
  saving: "儲存中…|Saving…",
  savedOnDevice: "已加密儲存於此裝置|Saved and encrypted on this device",
  saved: "已儲存|Saved",
  deleted: "已刪除|Deleted",
  deleting: "刪除中…|Deleting…",
  switchingPet: "正在切換貓咪…|Switching cats…",
  mergingRecords: "正在合併紀錄…|Merging records…",
  exportingBackup: "正在製作備份…|Preparing backup…",
  restoringBackup: "正在驗證並還原備份…|Checking and restoring backup…",
  ungrouping: "正在拆開事件…|Ungrouping records…",
  groupRemoved: "已拆開事件，原始紀錄已保留|Ungrouped. Original records kept.",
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
    "飼主紀錄，未經獸醫師驗證。英文依本機詞彙與飼主修訂整理，未翻譯處保留原文。|Caregiver report, not verified by a veterinarian. English uses local terminology and caregiver edits. Untranslated text is marked.",
  unknown: "未記錄|Not recorded",
  overviewLabel:
    "病程重點（依勾選紀錄統計，非發作次數）|Highlights (selected records, not symptom frequency)",
  privacy:
    "請定期備份，清除網站資料可能遺失尚未同步的紀錄。摘要預設在裝置翻譯，僅在你確認後將預覽中未排除的文字轉交 Gemini。|Back up regularly. Clearing site data may erase unsynced records. Summaries translate on device by default. Only selected text is sent to Gemini after your confirmation.",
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
      return e.details.customSymptom || t(e.details.symptomType);
    case "medical_visit": {
      const name = visitName(e);
      return [
        e.details.clinicName,
        name.key
          ? t(name.key)
          : name.text || (!e.details.visitType ? t("medical_visit") : ""),
        e.details.visitType ? t(e.details.visitType) : "",
      ]
        .filter((s, i, a) => s && a.indexOf(s) === i)
        .join(" · ");
    }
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
