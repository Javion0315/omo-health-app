import { documentKind, reportFields, type HomeFile } from "../domain/homeFiles";
export async function inspectReports(batch: HomeFile[]) {
  for (const attachment of batch) {
    if (attachment.file.mimeType !== "application/pdf") continue;
    try {
      const { reportText } = await import("./reportText");
      const text = await reportText(attachment.file.blob);
      if (!text) throw Error();
      const kind = documentKind(text);
      if (kind !== "other") attachment.file.documentType = kind;
      attachment.report = reportFields(text);
      attachment.labSource = text;
    } catch {
      attachment.unreadable = true;
    }
  }
}
