// Contact person, job details, interview rounds, no-reply reminders and the board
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
const job = (id, company, more) => ({
  id,
  company,
  role: "Clerk",
  day: day(0),
  status: "Applied",
  url: "",
  action: "",
  next: "",
  notes: "",
  ...more,
});
async function start(width, jobs, options) {
  const context = await browser.newContext({
    viewport: { width, height: 920 },
    ...options,
  });
  const p = await context.newPage();
  p.setDefaultTimeout(4000);
  p.setDefaultNavigationTimeout(20000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error" && !/net::|Failed to load/.test(m.text()))
      errors.push(m.text());
  });
  await p.goto(process.env.TEST_URL || "http://localhost:3000/");
  const put = async (list) => {
    await p.evaluate(
      (raw) => localStorage.setItem("bloom-v1", raw),
      JSON.stringify({ name: "Eiyra", goal: 8, jobs: list }),
    );
    await p.reload();
  };
  await put(jobs);
  const button = (name, at = p) =>
    at.getByRole("button", { name, exact: true });
  return {
    p,
    put,
    button,
    click: (name, at) => button(name, at).click(),
    nav: (name) => p.locator("nav").getByRole("button", { name }).click(),
    raw: () => p.evaluate(() => localStorage.getItem("bloom-v1")),
    get: async (company) => {
      const { jobs } = await p.evaluate(() =>
        JSON.parse(localStorage.getItem("bloom-v1")),
      );
      // what a round adds for showing must never end up in the saved record
      for (const j of jobs)
        for (const k of ["rid", "ivName", "went", "over", "focus"])
          assert(!(k in j), k + " was saved");
      return jobs.find((j) => j.company === company);
    },
    message: () => p.locator("dialog textarea").inputValue(),
    fits: async () =>
      assert(
        await p.evaluate(() => {
          const d = document.querySelector("dialog");
          return (
            document.documentElement.scrollWidth <= innerWidth &&
            (!d || d.scrollWidth <= d.clientWidth)
          );
        }),
      ),
    end: async () => {
      assert.deepEqual(errors, []);
      await context.close();
    },
  };
}
const file = (name, size = 1200) => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.alloc(size, "a"),
});
const kept = (p) =>
  p.evaluate(
    () =>
      new Promise((done) => {
        const o = indexedDB.open("bloom-files", 1);
        o.onsuccess = () => {
          const r = o.result
            .transaction("files")
            .objectStore("files")
            .getAllKeys();
          r.onsuccess = () => {
            o.result.close();
            done(r.result);
          };
        };
      }),
  );
async function keeps(p, n) {
  for (let i = 0; i < 30 && (await kept(p)).length !== n; i++)
    await p.waitForTimeout(50);
  assert.equal((await kept(p)).length, n);
}

// What was saved before rounds existed is shown, left alone, and kept when a round is added
async function older(width) {
  const old = job(1, "Oldco", {
    status: "Interview",
    ivDate: day(-3),
    ivTime: "10:00",
    ivType: "Phone call",
    ivWho: "Aina",
    ivWhere: "Level 3",
    prep: "Bring certificate",
    about: "Makes chairs",
    links: [{ name: "Site", url: "https://old.com/" }],
    files: [{ id: "f1", name: "jd.pdf", type: "application/pdf", size: 10 }],
    followed: day(-2),
    direct: true,
  });
  const { p, click, nav, raw, get, message, end } = await start(width, [old]);
  const before = await raw();
  for (const page of ["Applications", "Interviews", "Calendar", "Overview"])
    await nav(page);
  await nav("Interviews");
  const card = p.locator(".iv").first();
  const shown = await card.textContent();
  for (const t of ["10:00 AM", "3 days ago", "Aina", "Level 3", "jd.pdf"])
    assert(shown.includes(t), t);
  assert(!shown.includes("Round"));
  await click("View details");
  await click("Close", p.locator(".view"));
  // opening the application doesn't slip in a reminder it never had
  await nav("Applications");
  await p.locator(".name").click();
  await click("Edit");
  assert.equal(await p.inputValue("[name=next]"), "");
  await p.keyboard.press("Escape");
  assert.equal(await raw(), before);

  await nav("Interviews");
  await click("Add round");
  assert.equal(await p.locator("[name=about], [type=file]").count(), 0);
  await p.fill("[name=ivName]", "Final interview");
  await p.fill("[name=ivDate]", day(2));
  await p.fill("[name=ivTime]", "15:00");
  await click("Add round", p.locator("dialog"));
  const j = await get("Oldco");
  assert.deepEqual(
    j.rounds.map((r) => [r.ivName || "", r.ivDate, r.ivTime, r.ivType, r.prep]),
    [
      ["", day(-3), "10:00", "Phone call", "Bring certificate"],
      ["Final interview", day(2), "15:00", "Video call", ""],
    ],
  );
  assert.deepEqual(
    [j.rounds[0].ivWho, j.rounds[0].ivWhere, j.about, j.links, j.files],
    ["Aina", "Level 3", old.about, old.links, old.files],
  );
  for (const k of ["ivDate", "ivTime", "ivType", "ivWho", "ivWhere", "prep"])
    assert(!(k in j), k);
  assert.match(await p.locator(".slot").textContent(), /Round 2 · Final/);
  await click("Set a follow-up");
  assert.match(await message(), /Hello,[^]*invit[^]*3:00 PM/);
  await p.keyboard.press("Escape");
  // a backup of the new data can be restored
  await click("Settings");
  p.on("dialog", (d) => d.accept());
  await p.locator("[type=file]").setInputFiles({
    name: "b.json",
    mimeType: "application/json",
    buffer: Buffer.from(await raw()),
  });
  await p.locator("dialog").waitFor({ state: "detached" });
  assert.deepEqual(await get("Oldco"), j);
  await end();
}

async function details(width) {
  const { p, click, button, nav, get, message, fits, end } = await start(
    width,
    [],
  );
  await nav("Applications");
  await click("Add application");
  await p.fill("[name=company]", "Acme");
  await p.fill("[name=role]", "Engineer");
  await p.locator("[name=status]").selectOption("Saved");
  await p.fill("[name=day]", day(-9));
  await p.fill("[name=next]", "");
  await p.getByText("Job details").click();
  await p.fill("[name=closing]", day(2));
  await p.fill("[name=salary]", " RM 4,000 ");
  await p.fill("[name=place]", "Kuching");
  await p.getByLabel("Office or remote").selectOption("Hybrid");
  const picker = p.getByLabel("Add resume");
  await picker.setInputFiles(file("big.pdf", 5000001));
  assert.match(await p.locator(".error").textContent(), /over 5 MB/);
  await picker.setInputFiles(file("resume.txt"));
  await click("Remove resume.txt");
  await picker.setInputFiles(file("resume.txt"));
  await button("Remove resume.txt").waitFor();
  // a mistake in a closed part opens it instead of blocking silently
  const contact = p.locator("details", { hasText: "Contact person" });
  await p.getByText("Contact person").click();
  await p.fill("[name=cEmail]", "not an email");
  await p.getByText("Contact person").click();
  assert.equal(await contact.evaluate((d) => d.open), false);
  await p.locator("form .primary").click();
  assert.equal(await contact.evaluate((d) => d.open), true);
  assert.equal(await p.locator("dialog").count(), 1);
  await p.fill("[name=cEmail]", "");
  await fits();
  await p.locator("form .primary").click();
  let j = await get("Acme");
  assert.deepEqual(
    [j.closing, j.salary, j.place, j.mode, j.cv.name, "cName" in j],
    [day(2), "RM 4,000", "Kuching", "Hybrid", "resume.txt", false],
  );
  await keeps(p, 1);
  const row = p.locator(".row", { hasText: "Acme" });
  assert.match(await row.textContent(), /Closes in 2 days/);
  assert.match(await row.textContent(), /Kuching · Hybrid · RM.4,000/);

  // closing dates: in the calendar, and in Upcoming until you apply
  await nav("Calendar");
  if (day(2).slice(0, 7) !== day(0).slice(0, 7)) await click("Next month");
  await p.locator(".ClosingEvent").click();
  await click("Edit");
  assert.equal(await p.inputValue("[name=closing]"), day(2));
  await p.keyboard.press("Escape");
  await nav("Overview");
  assert.match(await p.locator("aside .event").textContent(), /Closing date/);
  await p.getByLabel("Status for Acme").selectOption("Applied");
  assert.equal((await get("Acme")).day, day(0));
  assert.equal(await p.locator("aside .event").count(), 0);
  await click("Undo");
  j = await get("Acme");
  assert.deepEqual([j.status, j.day], ["Saved", day(-9)]);
  await p.locator(".name").click();
  await click("Edit");
  await p.locator("[name=status]").selectOption("Applied");
  assert.equal(await p.inputValue("[name=day]"), day(0));
  await p.fill("[name=day]", day(-1));
  await p.locator("form .primary").click();
  assert.equal((await get("Acme")).day, day(-1));
  await nav("Calendar");
  if (day(2).slice(0, 7) !== day(0).slice(0, 7)) await click("Next month");
  assert.equal(await p.locator(".ClosingEvent").count(), 1);

  // a resume used for two jobs is only deleted with the last one
  await click("Add application");
  await p.fill("[name=company]", "Beta");
  await p.fill("[name=role]", "Clerk");
  await p.getByText("Job details").click();
  const id = (await get("Acme")).cv.id;
  await p.getByLabel("Resume you used before").selectOption(id);
  await p.locator("form .primary").click();
  assert.equal((await get("Beta")).cv.id, id);
  await nav("Applications");
  await p.locator(".name", { hasText: "Acme" }).click();
  await click("Edit");
  await click("Remove resume.txt");
  await p.locator("form .primary").click();
  assert.equal((await get("Acme")).cv, undefined);
  await p.waitForTimeout(200);
  await keeps(p, 1);
  await p.locator(".name", { hasText: "Beta" }).click();
  await click("Edit");
  const popup = p.waitForEvent("popup");
  await click("resume.txt");
  const tab = await popup;
  await tab.waitForURL(/^blob:/);
  await tab.close();
  await click("Delete");
  await click("Confirm");
  await keeps(p, 0);

  // contact person: asked for when it is needed, then used for the message
  await click("Set follow-up for Acme");
  const link = (name) =>
    p.locator("dialog").getByRole("link", { name }).getAttribute("href");
  assert.match(await link("Email"), /^https:\/\/mail\.google\.com\/.*&to=&su=/);
  assert.match(await link("WhatsApp"), /^https:\/\/wa\.me\/\?text=Hello%2C/);
  await click("Save a contact person");
  assert(await p.locator("[name=cName]").evaluate((e) => e.matches(":focus")));
  await p.fill("[name=cName]", "Aina Rahman, HR");
  await p.fill("[name=cEmail]", "aina+jobs@acme.com");
  await p.fill("[name=cPhone]", "012-345 6789");
  await p.locator("form .primary").click();
  assert.match(await message(), /^Hello Aina Rahman,\n/);
  assert.match(await link("Email"), /&to=aina%2Bjobs%40acme\.com&su=My%20app/);
  await p.locator("dialog textarea").fill("Hi & bye?\nLine 2");
  const chat = new URL(await link("WhatsApp"));
  assert.equal(chat.origin + chat.pathname, "https://wa.me/60123456789");
  assert.equal(chat.searchParams.get("text"), "Hi & bye?\nLine 2");
  assert.equal(
    new URL(await link("Email")).searchParams.get("body"),
    "Hi & bye?\nLine 2",
  );
  await fits();
  await p.keyboard.press("Escape");
  j = await get("Acme");
  assert.deepEqual(
    [j.cName, j.cEmail, j.cPhone, "focus" in j],
    ["Aina Rahman, HR", "aina+jobs@acme.com", "012-345 6789", false],
  );
  await end();

  // phones open their own mail app
  const phone = await start(width, [job(1, "Acme", { cEmail: "a@b.co" })], {
    hasTouch: true,
    isMobile: true,
  });
  await phone.nav("Applications");
  await phone.click("Set follow-up for Acme");
  assert.match(
    await phone.p
      .locator("dialog")
      .getByRole("link", { name: "Email" })
      .getAttribute("href"),
    /^mailto:a@b\.co\?subject=My.*&body=Hello%2C%0D%0A/,
  );
  await phone.end();
}

async function rounds(width) {
  const { p, put, click, button, nav, get, message, fits, end } = await start(
    width,
    [
      job(1, "Acme", {
        status: "Interview",
        cName: "Aina",
        cPhone: "+65 8123 4567",
        rounds: [
          { rid: "first", ivName: "Phone screening", ivDate: day(-4) },
          { rid: "2", ivName: "Test", ivDate: day(1), ivTime: "09:00" },
        ],
      }),
    ],
  );
  await nav("Interviews");
  const card = p.locator(".iv").first();
  assert.match(
    await card.locator(".slot").textContent(),
    /Round 2 · Test.*9:00 AM/,
  );
  assert.equal(await p.locator(".thanks").count(), 0); // they already answered
  await fits();

  // the earlier round: open it, write how it went
  await card.getByRole("button", { name: /Round 1 · Phone/ }).click();
  assert.match(await p.locator(".view .slot").first().textContent(), /Round 1/);
  assert.equal(
    await p.locator("dialog a", { hasText: "WhatsApp" }).getAttribute("href"),
    "https://wa.me/6581234567",
  );
  await click("Edit", p.locator("dialog"));
  await p.fill("[name=went]", "Went well");
  await click("Save details");
  assert.equal((await get("Acme")).rounds[0].went, "Went well");
  assert.equal((await get("Acme")).rounds[1].ivName, "Test");
  await click("View Acme");
  assert.match(await p.locator("dialog").textContent(), /Went well/);
  await click("Edit Round 1 · Phone screening");
  assert.equal(await p.inputValue("[name=ivDate]"), day(-4));
  assert.equal(await p.inputValue("[name=went]"), "Went well");
  await click("Cancel");

  // every round is in the calendar and opens on top
  await nav("Calendar");
  const month = (n) => day(n).slice(0, 7);
  if (month(-4) !== month(0)) await click("Previous month");
  await p.locator(".event", { hasText: "Phone screening" }).click();
  assert.match(await p.locator(".view .slot").first().textContent(), /Round 1/);
  await p.keyboard.press("Escape");
  await nav("Overview");
  assert.equal(await p.locator("aside .event").count(), 1);

  // finished, then invited again: the earlier ones stay finished
  await nav("Interviews");
  const status = p.getByLabel("Status for Acme");
  await status.selectOption("Done");
  await click("Write how it went");
  assert(await p.locator("[name=went]").evaluate((e) => e.matches(":focus")));
  await p.fill("[name=went]", "Hard questions");
  await click("Save details");
  assert.equal((await get("Acme")).rounds[1].went, "Hard questions");
  assert.equal(await status.inputValue(), "Done");
  await click("Add interview");
  await p.getByLabel("Application").selectOption({ index: 1 });
  assert.match(await p.locator("dialog").textContent(), /its next round/);
  await p.fill("[name=ivDate]", day(6));
  await p.getByLabel("Add file", { exact: true }).setInputFiles(file("t.txt"));
  await button("Remove t.txt").waitFor();
  await click("Add interview", p.locator("dialog"));
  let j = await get("Acme");
  assert.equal(j.status, "Interview");
  assert.deepEqual(
    j.rounds.map((r) => [r.ivDate, !!r.over]),
    [
      [day(-4), true],
      [day(1), true],
      [day(6), false],
    ],
  );
  assert.equal(j.files.length, 1);
  assert.match(await card.locator(".slot").textContent(), /Round 3/);
  await nav("Overview");
  assert.match(await p.locator("aside .event").textContent(), /round 3 · Acme/);

  // remove a round, after asking
  await nav("Interviews");
  await click("Edit", card);
  await click("Remove round");
  await click("Confirm");
  j = await get("Acme");
  assert.deepEqual(
    j.rounds.map((r) => r.rid),
    ["first", "2"],
  );
  assert.equal(j.files.length, 1);

  // an old round added for the record doesn't reopen a finished job
  await put([
    job(1, "Acme", {
      status: "Offer",
      rounds: [{ rid: "first", ivDate: day(-2) }],
    }),
    job(2, "Beta", { status: "Interview" }),
    job(3, "Gamma", { status: "Done", interviewed: true }),
  ]);
  await nav("Interviews");
  const add = async (company, name, on) => {
    await click("Add interview");
    const option = await p
      .locator("option", { hasText: company })
      .getAttribute("value");
    await p.getByLabel("Application").selectOption(option);
    await p.fill("[name=ivName]", name);
    await p.fill("[name=ivDate]", on);
    await click("Add interview", p.locator("dialog"));
  };
  await add("Acme", "First call", day(-9));
  j = await get("Acme");
  assert.deepEqual([j.status, j.rounds.length], ["Offer", 2]);
  await click("View Acme");
  assert.match(await p.locator(".view .slot").first().textContent(), /Round 2/);
  await p.keyboard.press("Escape");
  // one without a date is filled in, not doubled
  assert.equal(
    await p
      .locator(".iv", { hasText: "Beta" })
      .getByRole("button", { name: "Add round" })
      .count(),
    0,
  );
  await add("Beta", "Test", day(3));
  j = await get("Beta");
  assert.deepEqual(
    j.rounds.map((r) => [r.ivName, r.ivDate]),
    [["Test", day(3)]],
  );
  // a finished one without a date counts as the first
  await add("Gamma", "", day(4));
  j = await get("Gamma");
  assert.deepEqual([j.status, j.rounds.length], ["Interview", 2]);
  assert.match(
    await p.locator(".iv", { hasText: "Gamma" }).locator(".slot").textContent(),
    /Round 2/,
  );

  // waiting for the date of the next round, after one that was held
  await put([
    job(1, "Acme", {
      status: "Interview",
      rounds: [
        { rid: "first", ivDate: day(-3), ivWho: "Sarah Lim, Lead" },
        { rid: "2", ivName: "Final" },
      ],
    }),
  ]);
  await nav("Interviews");
  assert.match(
    await card.locator(".slot").textContent(),
    /Round 2 · Final.*Add the date/,
  );
  await click("Set follow-up for Acme");
  assert.match(await message(), /^Hello,[^]*Thank you for the interview on/);
  await end();
}

async function silence(width) {
  const { p, click, nav, get, message, end, fits } = await start(width, [
    job(1, "Quiet", { day: day(-8) }),
    job(2, "Twice", { day: day(-30), followed: day(-10), follows: 2 }),
    job(3, "Fresh", { day: day(-3) }),
    job(4, "Planned", { day: day(-20), next: day(2) }),
    job(5, "Asked", { day: day(-20), followed: day(-2) }),
    job(6, "Met", {
      day: day(-40),
      status: "Interview",
      ivDate: day(-9),
      followed: day(-8),
    }),
    job(7, "Ahead", {
      day: day(-40),
      status: "Interview",
      ivDate: day(3),
    }),
    job(8, "Closed", { day: day(-60), status: "Rejected" }),
  ]);
  const nudges = p.locator(".nudge");
  assert.deepEqual(
    (await nudges.allTextContents()).map((t) => t.replace(/^[A-Z]/, "")),
    [
      "Twice30 days since you appliedMove on",
      "Met9 days since the interviewFollow up",
      "Quiet8 days since you appliedFollow up",
    ],
  );
  await nav("Applications");
  const cell = async (name) =>
    (await p.locator(".row", { hasText: name }).locator(".next").textContent())
      .replace(/^Late/, "")
      .trim();
  assert.equal(await cell("Quiet"), "Follow up8 days, no reply");
  assert.equal(await cell("Twice"), "Move on?30 days, no reply");
  assert.equal(await cell("Fresh"), "SetWaiting 3 days");
  assert.match(await cell("Planned"), /Waiting 20 days$/);
  assert.equal(await cell("Asked"), "SetWaiting 20 days");
  assert.equal(await cell("Ahead"), "Set");
  assert.equal(await cell("Closed"), "–");
  await p.getByLabel("Filter status").selectOption("No reply");
  assert.equal(await p.locator(".name").count(), 3);
  await fits();

  // following up makes it quiet for a week
  await click("Set follow-up for Quiet");
  assert.match(await p.locator(".tip").textContent(), /8 days, no reply/);
  assert.match(await message(), /I applied for/);
  await click("Mark as done");
  assert.deepEqual(
    [(await get("Quiet")).follows, (await get("Quiet")).followed],
    [1, day(0)],
  );
  assert.equal(await p.locator(".name").count(), 2);
  await click("Set another reminder");
  await click("Mark as done"); // the same day counts once
  assert.equal((await get("Quiet")).follows, 1);

  // moving on, and changing your mind
  await click("Set follow-up for Twice");
  assert.match(await p.locator(".tip").textContent(), /followed up 2 times/);
  assert.match(await message(), /and wrote to you on/);
  await click("Move on");
  assert.equal((await get("Twice")).status, "Done");
  await p.getByLabel("Status for Met").selectOption("Offer"); // something else in between
  assert.equal((await get("Met")).status, "Offer");
  await p.getByLabel("Filter status").selectOption("Done");
  await p.getByLabel("Status for Twice").selectOption("Applied");
  await nav("Overview");
  await click("Move on from Twice");
  assert.equal((await get("Twice")).status, "Done");
  await click("Undo");
  const j = await get("Twice");
  assert.deepEqual([j.status, j.follows], ["Applied", 2]);
  assert.equal((await get("Met")).status, "Offer");

  // an answer starts the count again
  await nav("Applications");
  await p.getByLabel("Status for Twice").selectOption("Interview");
  assert.equal((await get("Twice")).follows, 0);
  await nav("Interviews");
  await end();
}

async function board(width) {
  const { p, click, button, nav, get, fits, end } = await start(width, [
    job(1, "Acme", { next: day(4), action: "Call" }),
    job(2, "Beta", { status: "Saved", closing: day(9), day: day(0) }),
    job(3, "Gamma", { status: "Saved", closing: day(3), day: day(-2) }),
    job(4, "Delta", { status: "Rejected" }),
  ]);
  await nav("Applications");
  await click("Board");
  await fits();
  const column = (name) => p.locator(".column[aria-label=" + name + "]");
  assert.deepEqual(await column("Saved").locator(".name").allTextContents(), [
    "GGammaClerk",
    "BBetaClerk",
  ]);
  assert.equal(await p.getByLabel("Filter status").count(), 0);
  if (width > 1000) {
    const card = (name) => p.locator(".card", { hasText: name });
    await card("Acme").dragTo(column("Offer"));
    assert.equal((await get("Acme")).status, "Offer");
    assert.equal(await column("Offer").locator(".card").count(), 1);
    assert.equal((await get("Acme")).action, "Call");
    await card("Gamma").dragTo(column("Saved")); // back where it was
    assert.equal((await get("Gamma")).status, "Saved");
    await card("Gamma").dragTo(column("Applied"));
    assert.deepEqual(
      [(await get("Gamma")).status, (await get("Gamma")).day],
      ["Applied", day(0)],
    );
    await click("Undo");
    assert.equal((await get("Gamma")).day, day(-2));
    await card("Delta").dragTo(column("Interview"));
    await click("Add details");
    await p.keyboard.press("Escape");
    assert.equal(await p.locator(".held, .over").count(), 0);
  } else {
    assert.equal(await column("Offer").isVisible(), false); // nothing in it
    await p.getByLabel("Status for Acme").selectOption("Offer");
    assert.equal((await get("Acme")).status, "Offer");
    assert.equal(await column("Offer").isVisible(), true);
  }
  await p.getByPlaceholder("Search company or role").fill("gam");
  assert.equal(await p.locator(".card").count(), 1);
  await p.locator(".card .name").click();
  await click("Edit");
  assert.equal(await p.inputValue("[name=company]"), "Gamma");
  await p.keyboard.press("Escape");
  await p.getByPlaceholder("Search company or role").fill("zzz");
  await p.getByText("No matching applications.").waitFor();

  // remembered, but a list picked on the Overview is a table
  await p.reload();
  await nav("Applications");
  assert.equal(await p.locator(".card").count(), 4);
  await nav("Overview");
  await p.locator(".stats button").nth(3).click();
  assert.equal(await p.locator(".row .name").count(), 1);
  await nav("Applications");
  await p.locator(".board").waitFor();
  await click("Table");
  assert.equal(await button("Table").getAttribute("aria-pressed"), "true");
  await p.reload();
  await nav("Applications");
  assert.equal(await p.locator(".row .name").count(), 4);
  await end();
}

try {
  const results = await Promise.allSettled(
    [1360, 390].flatMap((width) =>
      [older, details, rounds, silence, board].map((run) =>
        run(width).then(
          () => console.log(width, run.name, "passed"),
          (e) => {
            console.log(width, run.name, "FAILED", e.stack);
            throw e;
          },
        ),
      ),
    ),
  );
  if (results.some((r) => r.status === "rejected")) process.exitCode = 1;
} finally {
  await browser.close();
}
