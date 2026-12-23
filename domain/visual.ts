// Descriptive pixel statistics only. Never infer substances or clinical urgency.
const tones = ["red", "brown", "yellow", "dark", "light", "mixed"] as const;
export function inspectPatch(rgba: Uint8ClampedArray, width: number) {
  if (width < 1 || rgba.length !== width * width * 4) return;
  const counts = { red: 0, brown: 0, yellow: 0, dark: 0, light: 0, mixed: 0 };
  let seen = 0,
    edges = 0,
    pairs = 0;
  const brightness = (i: number) =>
    (rgba[i]! + 2 * rgba[i + 1]! + rgba[i + 2]!) / 4;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3]! < 200) continue;
    seen++;
    const r = rgba[i]!,
      g = rgba[i + 1]!,
      b = rgba[i + 2]!;
    const luminosity = brightness(i);
    if (r > 65 && r > 1.48 * g && r > 1.35 * b && g - b < 32) counts.red++;
    else if (luminosity < 52) counts.dark++;
    else if (r > 1.12 * g && g > 1.25 * b && luminosity < 160) counts.brown++;
    else if (r > 115 && g > 95 && Math.min(r, g) > 1.5 * b) counts.yellow++;
    else if (luminosity > 198) counts.light++;
    else counts.mixed++;
    for (const distance of [4, width * 4]) {
      if (
        i < distance ||
        (distance === 4 && i % (width * 4) === 0) ||
        rgba[i - distance + 3]! < 200
      )
        continue;
      pairs++;
      if (Math.abs(luminosity - brightness(i - distance)) > 32) edges++;
    }
  }
  if (seen < width * width * 0.6) return;
  const tone = tones.reduce((a, b) => (counts[b] > counts[a] ? b : a));
  return {
    tone: counts[tone] / seen >= 0.42 ? tone : ("mixed" as const),
    red: counts.red / seen >= 0.02,
    textured: pairs > 0 && edges / pairs >= 0.12,
  };
}
