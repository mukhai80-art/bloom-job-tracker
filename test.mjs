import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const day = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
try {
  await Promise.all(
    [1360, 390].map(async (width) => {
      const context = await browser.newContext({
        viewport: { width, height: 920 },
        permissions: ["clipboard-read", "clipboard-write"],
      });
      const p = await context.newPage();
      p.setDefaultTimeout(4000);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(process.env.TEST_URL || "http://localhost:3000/");
      const click = (name) =>
        p.getByRole("button", { name, exact: true }).click();
      const nav = (name) =>
        p.locator("nav").getByRole("button", { name }).click();
      const jobs = () =>
        p.evaluate(() => JSON.parse(localStorage.getItem("bloom-v1")).jobs);
      const fits = async () =>
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      await p.waitForSelector(".hero");
      await p.evaluate(() => document.fonts.ready);
      await fits();
      assert.match(await p.textContent("h1"), /Hello, Eiyra!/);
      assert.equal(await p.locator(".name, .event").count(), 0);
      assert.deepEqual(
        await p.locator(".stats b").allTextContents(),
        Array(4).fill("0"),
      );

      // a new application gets a reminder a week later
      await click("Add application");
      await p.fill("[name=company]", "Acme");
      await p.fill("[name=role]", "Engineer");
      await p.fill("[name=notes]", "Met at fair");
      assert.equal(await p.inputValue("[name=next]"), day(7));
      await p.locator("form .primary").click();

      // status straight from the table, kept after a reload
      await nav("Applications");
      await p.getByLabel("Status for Acme").selectOption("Offer");
      assert.match(
        await p.locator(".toast").textContent(),
        /You got an offer from Acme!Add salary and benefits/,
      );
      assert.equal(await p.locator(".cheer").count(), 1);
      await p.reload();
      await nav("Applications");
      assert.equal(await p.getByLabel("Status for Acme").inputValue(), "Offer");
      assert.equal((await jobs())[0].notes, "Met at fair");
      await p.getByLabel("Filter status").selectOption("Applied");
      await p.getByText("No matching applications.").waitFor();
      await p.getByLabel("Filter status").selectOption("All statuses");

      // follow-up: move, late, copy message, done, again
      await click("Change follow-up for Acme");
      await click("Tomorrow");
      await click("Save");
      assert.equal((await jobs())[0].next, day(1));
      await click("Change follow-up for Acme");
      await p.getByLabel("Remind me on").fill(day(-2));
      await click("Save");
      assert.match(await p.locator(".remind.late").textContent(), /^Late · /);
      await nav("Overview");
      await p.locator("aside .event.late").click();
      await click("Copy message");
      await click("Copied");
      const text = await p.evaluate(() => navigator.clipboard.readText());
      assert.match(text, /Engineer position at Acme/);
      assert.match(text, /Eiyra$/);
      await click("Mark as done");
      assert.deepEqual(
        [(await jobs())[0].next, (await jobs())[0].followed],
        ["", day(0)],
      );
      assert.equal(await p.locator("aside .event").count(), 0);
      await click("Set another reminder");
      assert.match(await p.locator(".lead").textContent(), /followed up today/);
      await click("Set reminder");
      assert.equal((await jobs())[0].next, day(7));

      // interview details, links and files
      await nav("Interviews");
      await p.getByText("No interviews yet").waitFor();
      await nav("Applications");
      await p.getByLabel("Status for Acme").selectOption("Interview");
      await click("Add details");
      await p.fill("[name=ivDate]", day(1));
      await p.fill("[name=ivTime]", "14:30");
      await p.fill("[name=ivWho]", "Sarah");
      await p.fill("[name=ivWhere]", "zoom.us/j/123");
      await p.fill("[name=about]", "Makes rockets <b>");
      await p.fill("[name=prep]", "Bring resume");
      await p.getByLabel("Link name").fill("Site");
      for (const bad of ["javascript:alert(1)", "not a link"]) {
        await p.getByLabel("Link address").fill(bad);
        await click("Save details");
        assert.match(
          await p.locator(".error").textContent(),
          /Check this link/,
        );
      }
      await p.getByLabel("Link address").fill("acme.com/careers");
      const file = (name, size, mimeType = "text/plain") => ({
        name,
        mimeType,
        buffer: Buffer.alloc(size, "a"),
      });
      const chooser = p.getByLabel("Add file", { exact: true });
      await chooser.setInputFiles(file("huge.pdf", 5000001));
      assert.match(await p.locator(".error").textContent(), /over 5 MB/);
      await chooser.setInputFiles([file("cv.txt", 1500), file("x.txt", 10)]);
      await click("Remove x.txt");
      await click("Save details");
      const j = (await jobs())[0];
      assert.equal(j.rounds[0].ivWhere, "https://zoom.us/j/123");
      assert.deepEqual(j.links, [
        { name: "Site", url: "https://acme.com/careers" },
      ]);
      assert.deepEqual(
        j.files.map((f) => [f.name, f.size]),
        [["cv.txt", 1500]],
      );
      assert.equal(j.next, day(7));
      const stored = () =>
        p.evaluate(
          () =>
            new Promise((done) => {
              const o = indexedDB.open("bloom-files", 1);
              o.onsuccess = () => {
                const r = o.result
                  .transaction("files")
                  .objectStore("files")
                  .count();
                r.onsuccess = () => {
                  o.result.close();
                  done(r.result);
                };
              };
            }),
        );
      const storedIs = async (n) => {
        for (let i = 0; i < 30 && (await stored()) !== n; i++)
          await p.waitForTimeout(50);
        assert.equal(await stored(), n);
      };
      await storedIs(1);
      await p.reload();
      await nav("Interviews");
      await fits();
      const card = p.locator(".iv");
      const shown = await card.textContent();
      for (const t of ["2:30 PM", "Tomorrow", "Sarah", "Makes rockets <b>"])
        assert(shown.includes(t), t);
      assert.equal(
        await card.getByRole("link", { name: "Join" }).getAttribute("href"),
        "https://zoom.us/j/123",
      );
      const popup = p.waitForEvent("popup");
      await card.getByRole("button", { name: /cv\.txt/ }).click();
      const tab = await popup;
      await tab.waitForURL(/^blob:/);
      assert.equal(
        await tab.evaluate(() => document.body.innerText.length),
        1500,
      );
      await tab.close();
      // cancelling drops files that were only picked
      await click("Edit");
      await chooser.setInputFiles(file("later.txt", 20));
      await p.getByText("later.txt").waitFor();
      await click("Cancel");
      await storedIs(1);

      // follow up from the interview card: before, after and once done
      await p.evaluate(() => {
        const d = JSON.parse(localStorage.getItem("bloom-v1"));
        delete d.jobs[0].followed;
        localStorage.setItem("bloom-v1", JSON.stringify(d));
      });
      await p.reload();
      await nav("Interviews");
      await click("Change follow-up for Acme");
      assert.match(
        await p.locator("dialog textarea").inputValue(),
        /Hello Sarah,[^]*confirm that I will be there on .* at 2:30 PM/,
      );
      await click("Remove");
      await click("Set follow-up for Acme");
      assert.equal(await p.getByLabel("Remind me on").inputValue(), day(2));
      await click("1 week after");
      await click("Set reminder");
      assert.equal((await jobs())[0].next, day(8));
      assert.match(await card.locator(".foot").textContent(), /Follow up: /);
      assert.equal(await p.locator(".thanks").count(), 0);
      await click("Change follow-up for Acme");
      await click("Remove");
      await click("Edit");
      await p.fill("[name=ivDate]", day(-1));
      await click("Save details");
      await p.getByText("Interview saved.").waitFor();
      await click("Set a follow-up");
      assert.match(
        await p.locator("dialog textarea").inputValue(),
        /Thank you for the interview on/,
      );
      await p.keyboard.press("Escape");
      await p.locator(".thanks").click();
      await click("Mark as done");
      assert.equal(await p.locator(".thanks").count(), 0);
      assert.match(await card.textContent(), /Followed up today/);
      await click("Set another reminder");
      await click("Set reminder");
      assert.equal((await jobs())[0].next, day(7));
      await click("Edit");
      await p.fill("[name=ivDate]", day(1));
      await click("Save details");
      assert.equal(await p.getByText("Interview saved.").count(), 0);

      // read-only details show everything and change nothing
      const kept = JSON.stringify(await jobs());
      await click("View details");
      const view = p.locator("dialog");
      assert.equal(await view.locator("input,select,textarea").count(), 0);
      const all = await view.textContent();
      for (const t of [
        "Acme",
        "Engineer",
        "2:30 PM",
        "Sarah",
        "https://zoom.us/j/123",
        "Makes rockets <b>",
        "Bring resume",
        "Site",
        "cv.txt",
        "Met at fair",
        "Follow up · ",
        "Last followed up today",
      ])
        assert(all.includes(t), t);
      await view.locator(".primary").click();
      await click("View Acme");
      assert.equal(await view.count(), 1);
      await p.keyboard.press("Escape");
      assert.equal(JSON.stringify(await jobs()), kept);

      // interview done, before its planned date, and back again
      const status = p.getByLabel("Status for Acme");
      await click("Change follow-up for Acme");
      await click("Remove");
      await p.evaluate(() => {
        const d = JSON.parse(localStorage.getItem("bloom-v1"));
        delete d.jobs[0].followed;
        localStorage.setItem("bloom-v1", JSON.stringify(d));
      });
      await p.reload();
      await nav("Interviews");
      await status.selectOption("Done");
      assert.match(await p.locator(".group h2").textContent(), /^Past/);
      assert.equal(await p.locator(".thanks").count(), 1);
      await click("Send a thank-you");
      assert.match(
        await p.locator("dialog textarea").inputValue(),
        /Thank you for the interview on/,
      );
      await click("Mark as done");
      assert.equal(await p.locator(".thanks").count(), 0);
      await p.reload();
      assert.equal(await p.locator("aside .event").count(), 0);
      assert.equal(await p.locator(".stats b").nth(2).textContent(), "1");
      await nav("Interviews");
      assert.equal(await status.inputValue(), "Done");
      await status.selectOption("Interview");
      assert.match(await p.locator(".group h2").textContent(), /^Coming up/);
      // a new date ahead brings a finished one back
      await status.selectOption("Done");
      await click("Edit");
      await p.fill("[name=ivDate]", day(5));
      await click("Save details");
      assert.equal(await status.inputValue(), "Interview");
      await click("Edit");
      await p.fill("[name=ivDate]", day(1));
      await click("Save details");

      // an application without an interview: done means no more reminders
      await nav("Applications");
      await click("Add application");
      await p.fill("[name=company]", "Delta");
      await p.fill("[name=role]", "Clerk");
      await p.locator("form .primary").click();
      await p.getByLabel("Status for Delta").selectOption("Done");
      assert.equal(
        await p.getByRole("button", { name: /follow-up for Delta/ }).count(),
        0,
      );
      await p.getByLabel("Filter status").selectOption("Done");
      assert.equal(await p.locator(".name").count(), 1);
      await nav("Interviews");
      assert.equal(await p.locator(".iv").count(), 1);
      await nav("Applications");
      await p.getByLabel("Status for Delta").selectOption("Applied");
      await click("Change follow-up for Delta");
      await p.keyboard.press("Escape");
      await p.locator(".name", { hasText: "Delta" }).click();
      await click("Edit");
      await click("Delete");
      await click("Confirm");
      await nav("Interviews");

      // add an interview for a company that was never applied to
      await click("Add interview");
      await click("Another company");
      await p.locator("form .primary").click(); // company is required
      assert.equal(await p.locator("dialog").count(), 1);
      await p.getByLabel("Company", { exact: true }).fill("Beta");
      await p.getByLabel("Position").fill("Analyst");
      await p.fill("[name=ivDate]", day(40));
      await p.getByLabel("Link address").fill("beta.com");
      await p.locator("form .primary").click();
      assert.equal(await p.locator(".iv").count(), 2);
      const beta = (await jobs()).find((x) => x.company === "Beta");
      assert.deepEqual(
        [beta.status, beta.day, beta.rounds[0].ivDate, beta.links[0].name],
        ["Interview", day(0), day(40), "beta.com"],
      );
      await nav("Overview");
      assert.deepEqual(await p.locator(".stats b").allTextContents(), [
        "1",
        "0",
        "2",
        "0",
      ]);
      assert.match(await p.textContent(".progress"), /1 of 8/);

      // add an interview for an earlier application, keeping what it had
      await click("Add application");
      await p.fill("[name=company]", "Gamma");
      await p.fill("[name=role]", "Tester");
      await p.fill("[name=notes]", "Keep me");
      await p.locator("form .primary").click();
      await p.evaluate(() => {
        const d = JSON.parse(localStorage.getItem("bloom-v1"));
        const g = d.jobs.find((x) => x.company === "Gamma");
        g.about = "Old notes";
        g.links = [{ name: "Old", url: "https://old.com/" }];
        localStorage.setItem("bloom-v1", JSON.stringify(d));
      });
      await p.reload();
      await nav("Interviews");
      await click("Add interview");
      await fits();
      await p.locator("form .primary").click(); // nothing chosen yet
      assert.equal(await p.locator("dialog").count(), 1);
      const options = p.getByLabel("Application").locator("option");
      assert.deepEqual((await options.allTextContents()).slice(1), [
        "Gamma · Tester (Applied)",
        "Beta · Analyst (Interview)",
        "Acme · Engineer (Interview)",
      ]);
      await p.fill("[name=prep]", "Typed first");
      await click("Another company");
      await click("From my applications");
      await p.getByLabel("Application").selectOption({ index: 1 });
      await p.fill("[name=ivTime]", "09:00");
      await p.fill("[name=ivDate]", day(41));
      await p.getByLabel("Link address").fill("new.com");
      await p.locator("form .primary").click();
      const gamma = (await jobs()).find((x) => x.company === "Gamma");
      assert.deepEqual(
        [gamma.status, gamma.notes, gamma.about, gamma.rounds.length],
        ["Interview", "Keep me", "Old notes", 1],
      );
      assert.deepEqual(
        [gamma.rounds[0].prep, gamma.rounds[0].ivDate],
        ["Typed first", day(41)],
      );
      assert.deepEqual(
        gamma.links.map((l) => l.url),
        ["https://old.com/", "https://new.com/"],
      );
      assert.equal(gamma.next, day(7));
      assert.equal((await jobs()).length, 3);
      for (const name of ["Beta", "Gamma"]) {
        await nav("Applications");
        await p.getByRole("button", { name, exact: false }).first().click();
        await click("Edit");
        await click("Delete");
        await click("Confirm");
      }
      assert.equal((await jobs()).length, 1);

      // calendar
      await nav("Calendar");
      await fits();
      const month = (n) => day(n).slice(0, 7);
      if (month(1) !== month(0)) await click("Next month");
      const cell = p.locator(".day:not(.other)", {
        has: p.locator(".InterviewChip"),
      });
      assert.equal(await cell.count(), 1);
      assert.match(await cell.textContent(), /2:30 PM Acme/);
      await cell.locator(".pickday").click({ position: { x: 20, y: 8 } });
      assert.equal(await p.locator(".event").count(), 1);
      await p.locator(".event").click();
      // opens to read, and can be edited from there
      assert.equal(
        await p.locator("dialog").locator("input,select").count(),
        0,
      );
      await p.locator("dialog").getByRole("button", { name: "Edit" }).click();
      assert.equal(await p.inputValue("[name=ivDate]"), day(1));
      await p.keyboard.press("Escape");
      await p.locator(".steps").getByText("Today").click();
      await p.getByText("Add application with a reminder here").click();
      assert.equal(await p.inputValue("[name=next]"), day(0));
      await p.keyboard.press("Escape");

      // rejected: no more reminders
      await nav("Applications");
      await p.getByLabel("Status for Acme").selectOption("Rejected");
      await nav("Calendar");
      assert.equal(await p.locator(".chip").count(), 0);

      // deleting removes its files too
      await nav("Applications");
      await p.locator(".name").click();
      await click("Edit");
      await click("Delete");
      await click("Confirm");
      await p.getByText("Add your first application").waitFor();
      await storedIs(0);

      await click("Settings");
      await p.fill("[name=name]", "Jo");
      await click("Save changes");
      await nav("Overview");
      assert.match(await p.textContent("h1"), /Jo/);
      assert.deepEqual(errors, []);
      console.log(width, "passed");
    }),
  );
} finally {
  await browser.close();
}
