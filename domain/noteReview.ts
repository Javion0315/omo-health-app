import type { EventRow } from "./model";
import { observation, emesis } from "./observationText";

// Only compare explicit observations. Missing or uncertain information is not a correction.
export function noteConflict(row: EventRow, note = row.notes) {
  if (
    row.category !== "symptom" ||
    row.details.symptomType !== "vomit" ||
    !note.trim()
  )
    return false;
  const { count, phases } = row.details;
  const parsed = observation(note);
  if (parsed.ambiguous || (!emesis.test(note) && parsed.phases.length < 2))
    return false;
  if (count && parsed.total && parsed.total !== count) return true;
  if (parsed.difference !== 0) return true;
  if (!phases?.length || !parsed.phases.length) return false;
  if (
    parsed.phases.length === 1 &&
    phases.length > 1 &&
    !/前|後|第|先|再|first|last|then/i.test(note)
  )
    return false;
  return (
    parsed.phases.length !== phases.length ||
    parsed.phases.some((p, i) => {
      const current = phases[i]!;
      return (
        p.count !== current.count ||
        (p.content !== "unknown" && p.content !== current.content)
      );
    })
  );
}
