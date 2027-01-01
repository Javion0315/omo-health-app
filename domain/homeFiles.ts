import { checkFile, MB, now, uid, type FileRow } from "./model";
import { parseVisitNote } from "./visitNote";

export function documentKind(text: string): FileRow["documentType"] {
  const matches = (
    [
      ["blood", /血檢|血液|血球|生化|blood|\bCBC\b/i],
      ["urinalysis", /驗尿|尿液|尿檢|urinalysis/i],
      ["vaccine", /疫苗|預防針|vaccin/i],
      ["xray", /X光|x[ -]?ray/i],
      ["ultrasound", /超音波|ultrasound/i],
      ["prescription", /處方|prescription/i],
      ["receipt", /收據|receipt|invoice/i],
      ["discharge", /出院|discharge/i],
      ["referral", /轉診|referral/i],
      ["surgery", /手術|surgery/i],
    ] as const
  ).filter(([, re]) => re.test(text));
  return matches.length === 1
    ? matches[0]![0]
    : /病歷|clinical/i.test(text)
      ? "clinical"
      : "other";
}
export function reportFields(text: string) {
  const lines = text
    .normalize("NFKC")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) =>
      /^(?:體重|體溫|醫療院所|醫院|診所|就醫原因|看診原因|就醫日期|就醫時間|weight|temperature|clinic|hospital|reason|visit date|visit time)\s*[:：]|^[\p{Script=Han}]{1,24}(?:動物醫院|動物診所|獸醫院)$|^[a-z][a-z '’-]{1,55} (?:clinic|hospital)$/iu.test(
        s,
      ),
    );
  return parseVisitNote(lines.join("\n")).fields;
}
export type HomeFile = {
  file: FileRow;
  target: number;
  report?: ReturnType<typeof reportFields>;
  unreadable?: boolean;
  labSource?: string;
  labText?: string;
  scan?: boolean;
};
export async function stageFiles(
  input: File[],
  existing: FileRow[],
  pending: HomeFile[],
  demo: boolean,
) {
  if (pending.length + input.length > 10) throw Error("limit");
  let total =
    existing.reduce((n, f) => n + f.size, 0) +
    pending.reduce((n, f) => n + f.file.size, 0);
  const result: HomeFile[] = [];
  for (const source of input) {
    total += source.size;
    if (total > 100 * MB) throw Error("limit");
    const file: FileRow = {
      id: uid(),
      eventId: uid(),
      filename: source.name,
      mimeType: source.type,
      size: source.size,
      blob: source,
      documentType: documentKind(source.name),
      createdAt: now(),
      isDemo: demo,
    };
    await checkFile(file);
    result.push({ file, target: 0 });
  }
  return result;
}

// A filename is only a hint, never a verified capture date.
export function fileDayHint(files: HomeFile[]) {
  const dates = new Set<string>();
  for (const { file, report } of files) {
    if (report?.date) return;
    const found = [
      ...file.filename.matchAll(
        /(?:^|\D)((?:19|20)\d{2})[-_.]?(\d{2})[-_.]?(\d{2})(?=\D|$)/g,
      ),
    ];
    if (found.length !== 1) return;
    const day = found[0]!.slice(1).join("-");
    const ms = Date.parse(day);
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== day)
      return;
    dates.add(day);
  }
  return dates.size === 1 ? [...dates][0] : undefined;
}
