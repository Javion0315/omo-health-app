import { test, expect } from "@playwright/test";
test("separate cats, private local batch entry and visit draft", async ({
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
  await expect(p.locator("h1")).toHaveText("新增紀錄");
  await p
    .getByLabel("一句話記錄", { exact: true })
    .fill("Nova 喝水30ml，吐了兩次");
  await expect(p.getByText("選用 Gemini 協助分類")).toHaveCount(0);
  await p.getByText(/本機拆分與核對/).click();
  expect(calls).toHaveLength(0);
  await expect(p.locator("fieldset")).toHaveCount(2);
  await p.getByText(/全部儲存/).click();
  await expect(p.locator(".row")).toHaveCount(2);
  await p.goto("/medical/new");
  await p.getByText("從近期症狀帶入").click();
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

test("visit notebook creates a weight and a reusable custom symptom together", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.getByText("建立貓咪檔案").click();
  await p.getByLabel("名字").fill("Juniper");
  const save = () =>
    p.getByRole("button", { name: "儲存", exact: true }).click();
  await save();
  await expect(p.locator(".hero")).toContainText("Juniper");
  await p.goto("/medical/new");
  await p.getByText("＋ 症狀、體重或用藥").click();
  await p.getByLabel("一併新增症狀").selectOption("other");
  await p.getByLabel("自訂症狀").fill("抓耳");
  await p.getByLabel("醫療院所").fill("Clinic B");
  await p.getByLabel("一併新增體重").fill("4.2");
  await p.getByLabel("體溫").fill("38.1");
  await p.getByLabel("治療處置").fill("Test care");
  await save();
  await expect(p.locator(".row")).toHaveCount(3);
  await p.goto("/records/new?cat=symptom");
  await expect(
    p.getByRole("button", { name: "抓耳", exact: true }),
  ).toHaveCount(0);
  await p.getByLabel("症狀類型").selectOption("other");
  await expect(p.locator('#knownSymptoms option[value="抓耳"]')).toHaveCount(1);
  await p.getByLabel("自訂症狀").fill("抓耳");
  await expect(p.getByLabel("自訂症狀")).toHaveValue("抓耳");
  await p.getByLabel("同時記錄就醫").check();
  await p.getByLabel("醫療院所").fill("Clinic C");
  await save();
  await expect(p.locator(".row")).toHaveCount(5);
  await p.goto("/records/new?cat=weight");
  await expect(p.getByLabel("當日就醫")).toBeVisible();
  await p.getByLabel("當日就醫").selectOption({ index: 1 });
  await p.locator("input[type=number]").first().fill("4.21");
  await save();
  await expect(p.locator(".row")).toHaveCount(6);
});

test("quick measurements are editable and keep the original note", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.getByText("體驗展示模式").click();
  await p.locator("nav .new").click();
  await p
    .getByLabel("一句話記錄", { exact: true })
    .fill("今天量體重 4.26 公斤");
  await expect(p.getByText(/待核對 4.26/)).toBeVisible();
  await p.getByText("套用並核對").click();
  const amount = p.locator("form input[type=number]").first();
  await expect(amount).toHaveValue("4.26");
  await amount.fill("4.28");
  await expect(p.getByLabel("補充觀察")).toHaveValue("今天量體重 4.26 公斤");
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(
    p.locator(".row").filter({ hasText: "4.28 kg" }).first(),
  ).toBeVisible();
});

test("inline symptom notes stay compact, editable and local", async ({
  page: p,
}) => {
  const sent: string[] = [];
  p.on("request", (r) => {
    if (r.method() === "POST") sent.push(r.url());
  });
  await p.goto("/");
  await p.getByText("體驗展示模式").click();
  await expect(p.locator(".hero")).toBeVisible();
  await p.locator("nav .new").click();
  await p.locator(".choices a").first().click();
  await expect(p.getByText("曾用症狀")).toHaveCount(0);
  await expect(p.getByText("新增一段")).not.toBeVisible();
  const note = p.getByLabel(/一句話記錄 · 補充觀察/);
  await note.fill("今天沒有嘔吐");
  await expect(p.getByLabel("症狀類型")).toHaveValue("other");
  await note.fill("咳嗽三次");
  await expect(p.getByLabel("症狀類型")).toHaveValue("cough");
  await expect(p.getByLabel("次數", { exact: true })).toHaveValue("3");
  const text = "吐了兩次，第一次是食物，第二次是水";
  await note.fill(text);
  await expect(p.getByLabel("症狀類型")).toHaveValue("vomit");
  await expect(p.locator(".sequence summary")).toContainText(
    "1 次 食物 → 1 次 液體",
  );
  await expect(p.getByTestId("handoff")).not.toBeVisible();
  await expect(p.locator("#symptom-help")).toContainText(
    "1 次 食物 → 1 次 液體",
  );
  await p.getByRole("button", { name: "確認並記錄" }).click();
  await p.locator(".row").filter({ hasText: text }).locator("a").click();
  await p.locator(".sequence summary").click();
  await expect(p.getByTestId("handoff")).toContainText("1 × 液體 / Liquid");
  await p.goto("/records/new?cat=symptom");
  await note.fill("咳嗽三次");
  await p.getByLabel("次數", { exact: true }).fill("4");
  await note.fill("咳嗽三次，早上");
  await expect(p.getByLabel("次數", { exact: true })).toHaveValue("4");
  expect(sent).toEqual([]);
});
