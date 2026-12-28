import { translationKey, type TranslationEntry, type EventRow } from "./model";

// Both visit entry points store the companion medication as a linked note.
// Split only a short name and an optional explicit dose or frequency.
export function linkedMedication(row: EventRow) {
  if (row.category !== "medication" || row.details.drug) return;
  const raw = row.notes?.trim();
  if (!raw) return;
  // Quick entry can include the action in the note. Keep that statement
  // verbatim and only extract a name following an explicit medication cue.
  const note = raw.replace(
    /^(?:(?:用藥|藥名|medication)\s*[:：]|(?:已經?|剛剛?|今天)?(?:餵了?藥|吃了藥|服了藥|服用了|給了藥)|(?:gave|took) medication\b)[：:\s]*/iu,
    "",
  );
  if (!row.details.relatedEventIds?.length && note === raw) return;
  const match =
    /^(.+?)(?:[\s,，]+((?:\d+(?:\.\d+)?\s*(?:(?:mg|mcg|ml|g)(?![a-z])|毫克|毫升|顆|錠|包|滴|次)|每日|每天|一天|每晚|早晚)[\s\S]*))?$/iu.exec(
      note,
    );
  const name = match?.[1];
  if (
    !name ||
    name.length > 80 ||
    !/^(?:[\p{Script=Han}A-Za-z][\p{Script=Han}A-Za-z0-9-]*|[A-Za-z][A-Za-z-]*(?: [A-Za-z][A-Za-z-]*)+)$/u.test(
      name,
    )
  )
    return;
  if (
    /[\d一二三四五六七八九十半兩](?:次|日|天|包|滴|錠|顆|毫克|毫升)|\d(?:mg|ml|mcg|g)$|[0-9](?:毫克|毫升)|可能|預計|明天|之後|剛剛|今天|已經|過敏|失敗|困難|提醒|時間|方式|教學|不|未|沒|無|停|服|餵|吃|給予|改用|使用|每日|每天|早晚|加上|以及|和|與|或|疑|忘|拒|(?:^| )(?:no|none|not|never|stopped?|held|take|took|and|or|unknown|daily|twice|once)(?: |$)/iu.test(
      name,
    )
  )
    return;
  return { name, rest: note !== raw ? raw : (match?.[2] ?? "") };
}

// A legacy notes key has no record ID. Only reuse it when all matching
// notes are bare linked names for this pet. A saved drug name wins.
export function translationMemory(
  entries: TranslationEntry[],
  rows: EventRow[],
) {
  const map = new Map(
    entries.map((item) => [translationKey(item), item] as const),
  );
  const candidates = new Set<string>(),
    ambiguous = new Set<string>();
  for (const row of rows) {
    if (!row.notes) continue;
    const med = linkedMedication(row);
    if (med && med.name === row.notes) candidates.add(row.notes);
    else ambiguous.add(row.notes);
  }
  for (const source of candidates) {
    if (ambiguous.has(source)) continue;
    const key = translationKey({ field: "notes", source });
    const old = map.get(key);
    if (!old) continue;
    const drug = { ...old, field: "drug" };
    const newKey = translationKey(drug);
    map.delete(key);
    if (!map.has(newKey)) map.set(newKey, drug);
  }
  return map;
}
