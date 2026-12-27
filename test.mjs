import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  for (const width of [1360, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 920 } });
    p.setDefaultTimeout(3000);
    p.on("pageerror", console.error);
    await p.goto(process.env.TEST_URL || "http://localhost:3000/");
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    await p.waitForSelector(".hero");
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: "/tmp/" + width + ".png" });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.match(await p.textContent("h1"), /Hello, Eiyra!/);
    assert.equal(await p.locator(".row strong, .event").count(), 0);
    assert.deepEqual(await p.locator(".stats b").allTextContents(), [
      "0",
      "0",
      "0",
      "0",
    ]);
    await click("Add application");
    await p.fill("[name=company]", "Acme");
    await p.fill("[name=role]", "Engineer");
    await p.fill("[name=next]", await p.inputValue("[name=day]"));
    await p.locator("form .primary").click();
    await p.reload();
    await p.getByText("Acme", { exact: false }).first().click();
    await p.selectOption("[name=status]", "Interview");
    await click("Save changes");
    await click("Applications");
    assert.equal(await p.locator(".badge").textContent(), "Interview");
    await click("Calendar");
    await p.locator(".event").click();
    await click("Delete");
    await click("Confirm");
    assert.equal(await p.locator(".event").count(), 0);
    await click("Settings");
    await p.fill("[name=name]", "Jo");
    await click("Save changes");
    await click("Overview");
    assert.match(await p.textContent("h1"), /Jo/);
    console.log(width, "passed");
  }
} finally {
  await browser.close();
}
