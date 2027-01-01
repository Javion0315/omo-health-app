import { now, wall, type EventRow, type Pet, type Place } from "./model";

export const deviceZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone;
export const locationOf = ({ country, city }: Place) => ({ country, city });
export const placeLabel = (p: Pick<Place, "country" | "city">) =>
  [p.country, p.city].join(" · ");
export const presets: Place[] = [
  { country: "台灣", city: "台北", timezone: "Asia/Taipei" },
  { country: "加拿大", city: "多倫多", timezone: "America/Toronto" },
  { country: "加拿大", city: "溫哥華", timezone: "America/Vancouver" },
];
export function residence(pet: Pet, day?: string) {
  const r = pet.residences
    ?.filter((r) => r.from <= (day ?? wall(now(), r.timezone)).slice(0, 10))
    .sort((a, b) => b.from.localeCompare(a.from))[0];
  return r ? { ...locationOf(r), timezone: r.timezone } : undefined;
}
export function places(pet: Pet, rows: EventRow[]) {
  const all = [
    ...(pet.residences ?? []),
    ...rows.flatMap((e) =>
      e.petId === pet.id && e.location
        ? [{ ...e.location, timezone: e.timezone }]
        : [],
    ),
  ];
  return [
    ...new Map(
      all.map((p) => [
        JSON.stringify([p.country, p.city, p.timezone]),
        { ...locationOf(p), timezone: p.timezone },
      ]),
    ).values(),
  ];
}
export function suggestPlace(
  pet: Pet,
  rows: EventRow[],
  when: string,
  clinic: string,
  text: string,
) {
  const home = when ? residence(pet, when) : undefined;
  const known = places(pet, rows);
  const normalized = text
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll("臺", "台");
  const mentioned = known.filter((p) =>
    normalized.includes(p.city.toLowerCase().replaceAll("臺", "台")),
  );
  const clinics = clinic.trim()
    ? rows.filter(
        (e) =>
          e.petId === pet.id &&
          e.category === "medical_visit" &&
          e.details.clinicName.trim().toLowerCase() ===
            clinic.trim().toLowerCase() &&
          e.location,
      )
    : [];
  const matches = known.filter((p) =>
    clinics.some(
      (e) =>
        e.location?.city === p.city &&
        e.location.country === p.country &&
        e.timezone === p.timezone,
    ),
  );
  const selected =
    mentioned.length === 1
      ? mentioned[0]
      : matches.length === 1
        ? matches[0]
        : home;
  const conflict =
    mentioned.length > 1 ||
    matches.length > 1 ||
    Boolean(
      selected &&
      [home, ...matches].some(
        (p) =>
          p &&
          (p.country !== selected.country ||
            p.city !== selected.city ||
            p.timezone !== selected.timezone),
      ),
    );
  return { selected, conflict };
}
