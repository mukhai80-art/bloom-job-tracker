// Stars, checklist, progress, comparing jobs and the bunny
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

// Choosing an application shows it to read. Only Edit opens the form
async function reading(width) {
  const { p, click, button, nav, raw, get, fits, end } = await start(width, [
    job(1, "Acme", {
      status: "Interview",
      stars: 4,
      url: "https://acme.com/job",
      closing: day(3),
      salary: "RM 3,500",
      place: "Miri",
      mode: "Hybrid",
      benefits: "Medical\n18 days",
      travel: "30 minutes",
      cv: { id: "f1", name: "cv.pdf", type: "application/pdf", size: 10 },
      cName: "Aina",
      cEmail: "aina@acme.com",
      cPhone: "012-345 6789",
      todo: [
        { text: "Update resume", done: true },
        { text: "Plan <b>trip</b>", done: false },
      ],
      notes: "Met at fair\n".repeat(30) + "The end",
      next: day(2),
      action: "Call back",
      followed: day(-1),
      ivDate: day(5),
      ivTime: "14:30",
      ivWho: "Sarah",
    }),
    job(2, "Bare"),
  ]);
  const before = await raw();
  const box = p.locator("dialog");
  const open = async (at) => {
    await at.click();
    assert.equal(await box.locator("h2").textContent(), "Application details");
    assert.equal(await box.locator("input, select, textarea").count(), 0);
    await fits();
  };
  await open(p.locator(".row .name", { hasText: "Acme" }));
  const text = await box.textContent();
  for (const t of [
    "Acme",
    "Clerk",
    "Interview",
    "Applied ",
    "Closing date ",
    "RM\u00a03,500",
    "Miri",
    "Hybrid",
    "18 days",
    "30 minutes",
    "cv.pdf",
    "Job posting",
    "Aina",
    "aina@acme.com",
    "012-345 6789",
    "2:30 PM",
    "Plan <b>trip</b>",
    "The end",
    "Call back",
    "Last followed up yesterday",
  ])
    assert(text.includes(t), t);
  assert.equal(await box.getByRole("img", { name: "4 of 5 stars" }).count(), 1);
  await click("View interview");
  assert.match(await box.textContent(), /Interview details.*Sarah/s);
  await p.keyboard.press("Escape");
  await nav("Applications");
  await open(p.locator(".row .name", { hasText: "Acme" }));
  await click("Open checklist");
  await p.getByLabel("New step").waitFor();
  await p.keyboard.press("Escape");
  await click("Board");
  await open(p.locator(".card .name", { hasText: "Bare" }));
  assert(!/undefined|null|NaN/.test(await box.textContent()));
  await box.locator(".primary").click();
  assert.equal(await box.count(), 0);
  await click("Compare");
  await open(p.locator(".compare .name", { hasText: "Acme" }));
  await p.keyboard.press("Escape");
  await click("Table");
  assert.equal(await raw(), before);

  // the form starts at its top, also after a long page of details
  await open(p.locator(".row .name", { hasText: "Acme" }));
  await click("Edit");
  assert.equal(await box.locator("h2").textContent(), "Edit application");
  assert.equal(await box.evaluate((e) => e.scrollTop), 0);
  await p.fill("[name=role]", "Manager");
  await click("Save changes");
  assert.equal((await get("Acme")).role, "Manager");
  await open(p.locator(".row .name", { hasText: "Acme" }));
  assert.match(await box.textContent(), /Manager/);
  assert.equal(await button("Edit").count(), 1);
  await end();
}

async function starsAndSteps(width) {
  const { p, click, button, nav, get, fits, end } = await start(width, [
    job(1, "Acme"),
    job(2, "Beta", { day: day(-3), notes: "Keep me" }),
    job(3, "Gone", { day: day(-4), status: "Rejected" }),
  ]);
  const names = async () =>
    (await p.locator(".row .name").allTextContents()).map((t) => t.slice(1));
  const star = (company, n) =>
    p
      .getByRole("group", { name: "Rating for " + company })
      .getByRole("button", { name: n + (n === 1 ? " star" : " stars") });
  await nav("Applications");
  assert.deepEqual(await names(), ["Acme", "Beta", "Gone"]);
  await star("Beta", 5).click();
  await star("Acme", 2).click();
  assert.equal((await get("Beta")).stars, 5);
  assert.equal((await get("Beta")).notes, "Keep me");
  assert.deepEqual(await names(), ["Acme", "Beta", "Gone"]);
  await p.getByLabel("Sort by").selectOption("Favourites first");
  assert.deepEqual(await names(), ["Beta", "Acme", "Gone"]);
  await p.reload();
  await nav("Applications");
  assert.deepEqual(await names(), ["Beta", "Acme", "Gone"]);
  await click("Board");
  assert.deepEqual(
    (await p.locator('[aria-label="Applied"] .name').allTextContents()).map(
      (t) => t.slice(1, 5),
    ),
    ["Beta", "Acme"],
  );
  await star("Acme", 2).click(); // the same star again
  assert(!("stars" in (await get("Acme"))));
  await click("Table");
  // in the form: only saved with the form
  await p.locator(".row .name", { hasText: "Acme" }).click();
  await click("Edit");
  await button("4 stars", p.locator("dialog")).click();
  assert(!("stars" in (await get("Acme"))));
  await click("Save changes");
  assert.equal((await get("Acme")).stars, 4);
  await click("Add application");
  await fits();
  await p.fill("[name=company]", "New");
  await p.fill("[name=role]", "Clerk");
  await button("3 stars", p.locator("dialog")).click();
  await p.locator("form .primary").click();
  assert.equal((await get("New")).stars, 3);

  // checklist: every change is saved while the window stays open
  assert.equal(await button("Checklist for Gone").count(), 0);
  await click("Checklist for Acme");
  await click("Update resume");
  await p.getByLabel("New step").fill("  Call <b>Aina</b> ");
  await p.keyboard.press("Enter");
  assert.equal(await p.getByLabel("New step").inputValue(), "");
  await p.getByLabel("New step").fill("   ");
  await p.keyboard.press("Enter");
  await p.getByLabel("Update resume", { exact: true }).check();
  await fits();
  assert.deepEqual((await get("Acme")).todo, [
    { text: "Update resume", done: true },
    { text: "Call <b>Aina</b>", done: false },
  ]);
  assert.match(await p.locator("dialog").textContent(), /1 of 2 done/);
  await click("Remove Call <b>Aina</b>");
  assert.match(await p.locator("dialog").textContent(), /All done/);
  await click("Add all");
  assert.equal((await get("Acme")).todo.length, 5);
  assert.equal(await p.getByText("Ideas to add").count(), 0);
  await p.locator("dialog .primary").click();
  assert.match(await button("Checklist for Acme").textContent(), /1 of 5 done/);
  // editing the application keeps the checklist
  await p.locator(".row .name", { hasText: "Acme" }).click();
  await click("Edit");
  await click("Save changes");
  assert.equal((await get("Acme")).todo.length, 5);
  await p.getByLabel("Status for Acme").selectOption("Interview");
  await nav("Interviews");
  await click("Checklist for Acme");
  await p.getByText("Practise common questions").waitFor();
  for (const t of (await get("Acme")).todo) await click("Remove " + t.text);
  assert(!("todo" in (await get("Acme"))));
  await end();
}

async function progress(width) {
  const s = await start(width, [job(1, "Saved", { status: "Saved" })]);
  const { p, put, click, nav, get, fits, end } = s;
  const numbers = () => p.locator(".funnel dd b").allTextContents();
  await nav("Applications");
  await click("Progress");
  await p.getByText("Nothing to show yet").waitFor();
  await put([
    job(1, "Acme"),
    job(2, "Beta", { status: "Interview" }),
    job(3, "Cara", { status: "Offer" }),
    job(4, "Dida", { status: "Rejected", ivDate: day(-5) }),
    job(5, "Echo", { status: "Interview", direct: true }),
    job(6, "Saved", { status: "Saved" }),
  ]);
  await nav("Applications");
  await click("Progress");
  await fits();
  assert.deepEqual(await numbers(), ["4", "3", "1"]);
  const text = await p.locator(".funnel").textContent();
  for (const t of [
    "75% of your applications got an interview",
    "33% of your interviews became an offer",
    "1 application still waiting for an answer, 1 not selected.",
    "Not counted: 1 interview you got without applying.",
    "only a few applications",
  ])
    assert(text.includes(t), t);
  // closing a job doesn't forget how far it got, a wrong click does
  await click("Table");
  const pick = (name, status) =>
    p.getByLabel("Status for " + name).selectOption(status);
  await pick("Cara", "Rejected");
  await pick("Cara", "Done");
  await pick("Beta", "Rejected");
  await pick("Acme", "Offer");
  await pick("Acme", "Applied");
  assert.equal((await get("Cara")).reached, "Offer");
  await click("Progress");
  assert.deepEqual(await numbers(), ["4", "3", "1"]);
  await click("Table");
  await pick("Beta", "Applied");
  await pick("Beta", "Rejected");
  assert(!("reached" in (await get("Beta"))));
  await click("Progress");
  assert.deepEqual(await numbers(), ["4", "2", "1"]);
  await end();
}

async function compare(width) {
  const { p, put, click, button, nav, get, fits, end } = await start(width, [
    job(1, "Acme"),
  ]);
  const heads = async () =>
    (await p.locator(".compare thead .name").allTextContents()).map((t) =>
      t.slice(1, 5),
    );
  await nav("Applications");
  await click("Compare");
  await p.getByText("Add at least two jobs").waitFor();
  await put([
    job(1, "Acme"),
    job(2, "Beta", { status: "Interview" }),
    job(3, "Cara", { status: "Offer", salary: "RM 4,000", place: "Miri" }),
    job(4, "Dida", { status: "Rejected" }),
  ]);
  await nav("Applications");
  await click("Compare");
  assert.deepEqual(await heads(), ["Cara", "Beta"]);
  const add = p.getByLabel("Add a job to compare");
  assert.equal(await add.locator("option").count(), 2);
  await add.selectOption({ index: 1 });
  assert.equal(await add.count(), 0);
  assert.deepEqual(await heads(), ["Cara", "Beta", "Acme"]);
  await fits();
  assert(
    await p.evaluate(() => {
      const b = [...document.querySelectorAll(".compare .badge")].map((e) =>
        e.getBoundingClientRect(),
      );
      return b.every((r, i) => !i || r.left >= b[i - 1].right);
    }),
  );
  await click("Stop comparing Beta");
  assert.deepEqual(await heads(), ["Cara", "Acme"]);
  // Add opens the form at the right box and comes back
  for (const [title, key, value] of [
    ["salary", "salary", "RM 3,500"],
    ["benefits", "benefits", "Medical\n18 days"],
    ["travel time", "travel", "30 minutes"],
    ["notes", "notes", "Nice team"],
  ]) {
    await click("Add " + title + " for Acme");
    const box = p.locator("[name=" + key + "]");
    assert(await box.evaluate((e) => e.matches(":focus")), key);
    await box.fill(value);
    await click("Save changes");
    assert.equal((await get("Acme"))[key], value);
    assert.equal(await button("Add " + title + " for Acme").count(), 0);
  }
  assert.deepEqual(await heads(), ["Cara", "Acme"]);
  // a second offer leads here
  await click("Table");
  await p.getByLabel("Status for Beta").selectOption("Offer");
  await click("Compare offers");
  assert.deepEqual(await heads(), ["Beta", "Cara"]);
  await end();
}

async function bunny(width) {
  const { p, put, click, nav, fits, end } = await start(width, []);
  const says = async (mood, text) => {
    await p.locator(".meadow .bunny." + mood).waitFor({ state: "attached" });
    assert.match(await p.locator(".says").textContent(), text);
    await fits();
  };
  const flowers = () => p.locator(".flower").count();
  await says("calm", /Keep going/);
  assert.equal(await flowers(), 0);
  await put([job(1, "Acme"), job(2, "Wish", { status: "Saved" })]);
  await says("calm", /Keep going/);
  assert.equal(await flowers(), 1);
  assert.match(await p.textContent(".hero"), /1 flower in your meadow/);
  await put([job(1, "Acme", { day: day(-7), next: day(1) })]);
  await says("sleepy", /rest is fine/);
  await put([
    job(1, "Acme", { status: "Interview" }),
    job(2, "Beta", { status: "Interview", ivDate: day(1), ivTime: "09:00" }),
  ]);
  await says("happy", /Interview with Beta tomorrow\. You can do it!/);
  await put([job(1, "Acme", { status: "Interview" })]);
  await says("happy", /Acme wants to interview you!/);
  await put(Array.from({ length: 30 }, (_, i) => job(i + 1, "Co" + i)));
  await says("happy", /weekly goal/);
  assert.equal(await flowers(), 24);
  assert.match(await p.textContent(".hero"), /30 flowers/);

  // it jumps up for good news only, and doesn't stay
  await put([job(1, "Acme"), job(2, "Beta")]);
  const cheer = p.locator(".cheer");
  await p.getByLabel("Status for Acme").selectOption("Saved");
  assert.equal(await cheer.count(), 0);
  await p.getByLabel("Status for Acme").selectOption("Interview");
  assert.equal(await cheer.count(), 1);
  await nav("Interviews");
  assert.equal(await cheer.count(), 0);
  await click("Add interview");
  await p.getByLabel("Application").selectOption({ index: 2 });
  await p.fill("[name=ivDate]", day(4));
  await p.locator("form .primary").click();
  assert.equal(await cheer.count(), 1);
  await cheer.waitFor({ state: "detached" });
  await click("Add details", p.locator(".iv", { hasText: "Beta" })); // a small change isn't news
  await p.fill("[name=ivWho]", "Aina");
  await click("Save details");
  assert.equal(await cheer.count(), 0);
  await nav("Applications");
  await p.locator(".row .name", { hasText: "Acme" }).click();
  await click("Edit");
  await p.locator("dialog [name=status]").selectOption("Offer");
  await click("Save changes");
  assert.equal(await cheer.count(), 1);
  await click("Add salary and benefits");
  assert(await p.locator("[name=salary]").evaluate((e) => e.matches(":focus")));
  await p.fill("[name=salary]", "RM 5,000");
  await click("Save changes");
  await nav("Overview");
  await says("party", /You got an offer from Acme!/);
  await end();
}

// A backup with the new parts comes back whole, a broken one is refused
async function backup(width) {
  const { p, nav, get, end } = await start(width, []);
  const asked = [];
  p.on("dialog", (d) => {
    asked.push(d.type());
    d.accept();
  });
  const full = {
    stars: 3,
    todo: [{ text: "Call", done: true }],
    benefits: "Medical",
    travel: "5 minutes",
    reached: "Offer",
    status: "Rejected",
  };
  const load = async (more) => {
    asked.length = 0;
    await p.getByRole("button", { name: "Settings", exact: true }).click();
    await p.locator("dialog [type=file]").setInputFiles({
      name: "b.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          name: "Eiyra",
          goal: 8,
          jobs: [job(1, "Acme", more)],
        }),
      ),
    });
    while (!asked.length) await p.waitForTimeout(20);
    if (asked[0] === "alert") await p.keyboard.press("Escape");
    return asked[0];
  };
  for (const bad of [
    { stars: 6 },
    { stars: "5" },
    { todo: "x" },
    { todo: [null] },
    { todo: [{ text: 1, done: true }] },
    { travel: 5 },
  ])
    assert.equal(await load(bad), "alert", JSON.stringify(bad));
  assert.equal(await load(full), "confirm");
  const { stars, todo, benefits, travel, reached } = await get("Acme");
  assert.deepEqual(
    { stars, todo, benefits, travel, reached, status: "Rejected" },
    full,
  );
  await nav("Applications");
  await end();
}

try {
  for (const part of [reading, starsAndSteps, progress, compare, bunny, backup])
    await Promise.all(
      [1360, 390].map((width) =>
        part(width).then(() => console.log(width, part.name, "passed")),
      ),
    );
} finally {
  await browser.close();
}
