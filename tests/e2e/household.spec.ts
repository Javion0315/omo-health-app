import { test, expect } from "@playwright/test";
test("separate cats, consent, batch entry and visit draft", async ({
  page: p,
}) => {
  test.setTimeout(90000);
  const calls: string[] = [];
  await p.route("**/api/organize", async (route) => {
    calls.push(route.request().postData()!);
    await route.fulfill({ status: 503, json: {} });
  });
  await p.goto("/");
  await p.getByText("建立貓咪檔案").click();
  const create = async (name: string) => {
    await p.getByLabel("名字").fill(name);
    await p.getByRole("button", { name: "儲存", exact: true }).click();
    await expect(p.locator(".hero")).toContainText(name);
  };
  await create("Nova");
  await p.locator("nav .new").click();
  await p.getByLabel("一句話記錄").fill("Nova 喝水30ml，吐了兩次");
  await p.getByText("選用 Gemini 協助分類").click();
  expect(calls).toHaveLength(0);
  await p.getByText("同意本次傳送並分類").click();
  await expect(p.getByText(/Gemini 無法使用/)).toBeVisible();
  expect(calls).toHaveLength(1);
  expect(calls[0]).not.toMatch(/Nova|喝水|吐了/);
  await expect(p.locator("fieldset")).toHaveCount(2);
  await p.getByText(/全部儲存/).click();
  await expect(p.locator(".row")).toHaveCount(2);
  await p.goto("/medical/new");
  await p.getByText("帶入原因並連結上述紀錄").click();
  await expect(p.getByLabel("就醫原因", { exact: false }).last()).toHaveValue(
    /嘔吐紀錄 1/,
  );
  await p.getByLabel("醫療院所").fill("Clinic A");
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(p.locator(".row")).toHaveCount(3);
  await p.goto("/");
  await p.getByRole("button", { name: /新增貓咪/ }).click();
  await create("Leo");
  await p.reload();
  await expect(p.locator(".hero")).toContainText("Leo");
  await expect(p.locator("body")).not.toContainText("Clinic A");
  await p.goto("/medical/new");
  await expect(p.getByText("帶入原因並連結上述紀錄")).toHaveCount(0);
  await expect(p.getByText("Clinic A")).toHaveCount(0);
  await p.goto("/");
  await p.getByRole("button", { name: /1 · Nova/ }).click();
  await expect(p.locator(".hero")).toContainText("Nova");
  await p.goto("/timeline?view=all");
  await expect(p.locator(".row")).toHaveCount(3);
});

test("settings adds personal cats from demo and personal modes", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.getByText("體驗展示模式").click();
  await expect(p.locator(".hero")).toContainText("Omo");
  for (const name of ["Nova", "Leo"]) {
    await p.goto("/settings");
    await p.getByRole("button", { name: "新增貓咪檔案" }).click();
    await expect(p.getByLabel("名字")).toHaveValue("");
    await p.getByLabel("名字").fill(name);
    await p.getByRole("button", { name: "儲存", exact: true }).click();
    await expect(p.locator(".hero")).toContainText(name);
  }
  await p.goto("/settings");
  await p.getByRole("button", { name: /1 · Nova/ }).click();
  await expect(p.locator(".hero")).toContainText("Nova");
  await p.goto("/settings");
  await p.getByRole("button", { name: "展示模式", exact: true }).click();
  await expect(p.locator(".hero")).toContainText("Omo");
});

test("cat photos survive switching, replacement, deletion and backup restore", async ({
  page: p,
}) => {
  test.setTimeout(90000);
  await p.goto("/");
  await p.getByText("建立貓咪檔案").click();
  const input = p.locator(".photo-editor input[type=file]");
  const preview = p.locator(".portrait img");
  const save = async (name: string) => {
    await p.getByRole("button", { name: "儲存", exact: true }).click();
    await expect(p.locator(".hero")).toContainText(name);
  };
  await p.getByLabel("名字").fill("Nova");
  await input.setInputFiles("public/omo.webp");
  await expect(preview).toHaveAttribute("src", /^data:image\/jpeg/);
  const portrait = await preview.getAttribute("src");
  await input.setInputFiles({
    name: "fake.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("fake"),
  });
  await expect(p.getByText(/無法讀取照片/)).toBeVisible();
  await expect(preview).toHaveAttribute("src", portrait!);
  await save("Nova");
  await p.reload();
  await expect(p.locator(".hero img")).toHaveAttribute("src", portrait!);
  await p.getByRole("button", { name: /新增貓咪/ }).click();
  await p.getByLabel("名字").fill("Leo");
  await input.setInputFiles("public/demo/photo.jpg");
  await expect(preview).toBeVisible();
  await save("Leo");
  const nova = p.getByRole("button", { name: /1 · Nova/ });
  await expect(nova).toHaveAttribute("aria-pressed", "false");
  await nova.locator("img").click();
  await expect(nova).toHaveAttribute("aria-pressed", "true");
  await expect(p.locator(".hero img")).toHaveAttribute("src", portrait!);
  await p.goto("/settings");
  const download = p.waitForEvent("download");
  await p.getByText(/完整備份/).click();
  const backup = await (await download).path();
  await input.setInputFiles("public/demo/photo.jpg");
  await expect(preview).not.toHaveAttribute("src", portrait!);
  await p.getByRole("button", { name: "移除照片" }).click();
  await save("Nova");
  await expect(p.locator(".hero img")).toHaveAttribute("src", "/omo.webp");
  await p.goto("/settings");
  p.once("dialog", (d) => d.accept());
  await p.locator('input[accept=".json"]').setInputFiles(backup);
  await expect(p.locator(".hero img")).toHaveAttribute("src", portrait!);
  await expect(p.locator(".cat-picker img")).toHaveCount(2);
});
