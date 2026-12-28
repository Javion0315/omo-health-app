import type { Data } from "../infrastructure/repo";
/** Merge private rows only. Never replace data or silently combine pets by name. */
export function mergePrivate(
  current: Data,
  incoming: Data,
  pairs: Map<string, string>,
) {
  const result = structuredClone(current);
  const petIds = new Map<string, string>();
  for (const p of incoming.pets.filter((p) => !p.isDemo)) {
    const target = pairs.get(p.id) ?? p.id;
    const existing = current.pets.find((x) => x.id === target && !x.isDemo);
    if (target !== p.id && !existing) throw Error("invalid");
    if (
      existing &&
      existing.name.trim().toLowerCase() !== p.name.trim().toLowerCase()
    )
      throw Error("invalid");
    if (!existing) result.pets.push(p);
    petIds.set(p.id, target);
  }
  if (!petIds.size) throw Error("invalid");
  if (!result.settings.activePetId)
    result.settings.activePetId = result.pets.find((p) => !p.isDemo)?.id;
  const add = incoming.events.filter((e) => !e.isDemo);
  const added = new Set(add.map((e) => e.id));
  result.events.push(
    ...add.map((e) => ({ ...e, petId: petIds.get(e.petId)! })),
  );
  result.files.push(...incoming.files.filter((f) => !f.isDemo));
  result.episodes.push(
    ...incoming.episodes
      .filter((e) => petIds.has(e.petId))
      .map((e) => ({ ...e, petId: petIds.get(e.petId)! })),
  );
  result.settings.preferences.separateEventIds.push(
    ...incoming.settings.preferences.separateEventIds.filter((id) =>
      added.has(id),
    ),
  );
  return result;
}
