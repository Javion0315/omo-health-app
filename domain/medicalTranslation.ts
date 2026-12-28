import { reportEnglish } from "./reportEnglish";
import { checkedDraft } from "./translation";

// Preserve numeric results, ranges, signs, units and Latin names verbatim.
export async function translateMedical(
  field: string,
  source: string,
  translate: (text: string) => Promise<string>,
) {
  const chunks = source.split(/(\p{Script=Han}+)/u);
  if (chunks.length > 161) return "";
  const output: string[] = [];
  for (const [index, part] of chunks.entries()) {
    if (!part) continue;
    if (index % 2 === 0) {
      output.push(part);
      continue;
    }
    const local = reportEnglish(field, part);
    let english = local;
    if (local.startsWith("Original (untranslated):")) {
      english = checkedDraft(part, await translate(part)).replace(/\.$/, "");
      if (!english) return "";
    }
    if (/[\da-z]$/i.test(chunks[index - 1] ?? "")) output.push(" ");
    output.push(english);
    if (/^[\da-z]/i.test(chunks[index + 1] ?? "")) output.push(" ");
  }
  return output.join("");
}
