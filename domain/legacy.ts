import { blankPet, now, utc, uid, eventSchema, type EventRow } from "./model";
import type { SavedRecord } from "./member";
export function legacyEvent(r: SavedRecord, petId: string): EventRow {
  const at = utc(r.when.slice(0, 16), r.zone);
  const detail =
    r.kind === "visit"
      ? [
          r.first !== null && r.last !== null
            ? "嘔吐次數 / Episodes · " + (r.first + r.last)
            : "",
          "未消化食物 / Undigested food × " + (r.first ?? "—"),
          "液體 / Liquid × " + (r.last ?? "—"),
          "進食 / Food eaten · " + (r.food || "未記錄 / Unknown"),
          r.detail,
        ]
          .filter(Boolean)
          .join("\n")
      : r.detail;
  return eventSchema.parse({
    id: uid(),
    petId,
    occurredAt: at,
    timezone: r.zone,
    notes: detail,
    createdAt: now(),
    updatedAt: now(),
    isDemo: false,
    category: r.kind === "visit" ? "medical_visit" : "other",
    details:
      r.kind === "visit"
        ? {
            clinicName: "未記錄 / Unknown",
            reason: "嘔吐 / Vomiting",
            ...(/急診/.test(r.detail) ? { visitType: "emergency" } : {}),
          }
        : {},
  });
}
export function legacyJournal(rows: SavedRecord[]) {
  const pets = [...new Set(rows.map((r) => r.pet))].map((name) => ({
    ...blankPet(),
    name,
  }));
  const events = rows.map((r) =>
    legacyEvent(r, pets.find((p) => p.name === r.pet)!.id),
  );
  return { pets, events };
}
