import { test, expect } from "@playwright/test";
for (const visitFirst of [true, false]) {
  test(
    "shares reviewed medication names starting with " +
      (visitFirst ? "visit" : "standalone"),
    async ({ page: p }) => {
      test.setTimeout(90000);
      await p.goto("/");
      await p.getByText("建立貓咪檔案").click();
      await p.getByLabel("名字").fill("Maple");
      const save = p.getByRole("button", { name: "儲存", exact: true });
      await save.click();
      await expect(p.locator(".hero")).toBeVisible();
      const box = p.locator(".translations");
      for (const visit of [visitFirst, !visitFirst]) {
        if (visit) {
          await p.goto("/medical/new");
          await p.getByLabel("醫療院所").fill("松林動物醫院");
          await p.getByLabel("就醫原因").fill("初診");
          await p.getByText(/症狀、體重或用藥/).click();
          await p.getByLabel("同次用藥").fill("合成藥甲 2 mg 每日一次");
        } else {
          await p.goto("/records/new?cat=symptom");
          await p.getByLabel("紀錄類別").selectOption("medication");
          await p.getByLabel("藥物名稱").fill("合成藥甲");
        }
        await save.click();
        await p.locator(".row").first().waitFor();
        await p.goto("/vet-visit");
        await p.getByLabel("摘要語言").selectOption("both");
        await p.getByText("產生摘要草稿").click();
        await box.locator("summary").click();
        await expect(box.getByLabel(/藥物名稱/)).toHaveCount(1);
        if (visit === visitFirst) {
          await box.getByLabel(/藥物名稱/).fill("Synthetic Drug A");
          await p.getByLabel(/已核對/).check();
          await expect(
            p.getByRole("button", { name: "複製文字", exact: true }),
          ).toBeEnabled();
        }
      }
      await expect(
        p.locator("article .medicine").filter({ hasText: "Synthetic Drug A" }),
      ).toHaveCount(2);
      await expect(p.locator("article")).toContainText("2 mg 每日一次");
    },
  );
}
