import { it, expect } from "vitest";
import { reportEnglish } from "../../domain/reportEnglish";
import { clinical } from "../../domain/clinical";
import { blankPet, eventSchema, uid, now } from "../../domain/model";

it("renders English details in every visit report without overwriting the journal", () => {
  const p = blankPet();
  const e = eventSchema.parse({
    id: uid(),
    petId: p.id,
    isDemo: false,
    category: "medical_visit",
    occurredAt: "2025-04-20",
    timezone: "Asia/Taipei",
    createdAt: now(),
    updatedAt: now(),
    notes: "2025/04/20 松林動物醫院 咳嗽 體重 4.62 kg",
    details: {
      reason: "咳嗽",
      clinicName: "松林動物醫院",
      treatments: "改為腸胃處方，觀察二至三個月",
    },
  });
  for (const mode of ["quick", "comprehensive", "episode"] as const) {
    const en = clinical(p, [e], [], "en", mode, "2025-04-22").visits[0]!;
    expect(en).toContain("Reason — Cough");
    expect(en).toContain("Clinic — Veterinary Hospital (松林動物醫院)");
    expect(en).toContain(
      "Switched to a gastrointestinal prescription (type unspecified), Observation for 2–3 months",
    );
    expect(en).toContain(
      "2025/04/20 Veterinary Hospital (松林動物醫院) Cough Weight 4.62 kg",
    );
    expect(
      clinical(p, [e], [], "zh-TW", mode, "2025-04-22").visits[0],
    ).toContain(e.notes);
  }
});
it("preserves uncertainty, measurements and unverified status", () => {
  expect(reportEnglish("reason", "嘔吐")).toBe("Vomiting");
  expect(reportEnglish("treatments", "觀察一至二個月")).toBe(
    "Observation for 1–2 months",
  );
  expect(reportEnglish("reason", "沒有嘔吐")).toBe("No vomiting");
  expect(reportEnglish("reason", "疑似嘔吐")).toBe("Possible vomiting");
  expect(reportEnglish("notes", "嘔吐兩次 體溫 38.3°C")).toBe(
    "Vomiting × 2 Temperature 38.3 °C",
  );
  expect(
    reportEnglish(
      "appearance",
      "AI 外觀推測（未確認） · 疑似可見飼料顆粒或食物塊。",
    ),
  ).toContain("(unverified)");
  for (const s of [
    "否認有嘔吐",
    "未排除腹瀉",
    "無 嘔吐",
    "未確認，建議另行複診",
    "do not 嘔吐",
    "暫停處方",
    "嘔吐？",
  ])
    expect(reportEnglish("reason", s)).toBe("Original (untranslated): " + s);
  expect(reportEnglish("drug", "止吐藥")).toBe("Antiemetic medication");
  expect(reportEnglish("notes", "weight 3.12 kg")).toBe("weight 3.12 kg");
});
