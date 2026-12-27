// What was saved before signing in moves to the account: never lost, never doubled
import assert from "node:assert/strict";
import { day, fakeCloud, until } from "./fake-cloud.mjs";
const job = (id, company, more) => ({
  id,
  company,
  role: "Clerk",
  day: day(-1),
  status: "Applied",
  url: "",
  action: "",
  next: "",
  notes: "",
  ...more,
});
const record = (jobs, more) => ({ name: "Eiyra", goal: 8, jobs, ...more });
const names = (jobs) => jobs.map((j) => j.company).sort();
const shown = async (p) =>
  (await p.locator(".row .name").allTextContents())
    .map((t) => t.slice(1)) // after the initial
    .sort();
// Everything an empty list says from now on, however short
const listen = (p) =>
  p.evaluate(() => {
    const heard = (window.heard = new Set());
    const look = () => {
      const text = document.querySelector(".list > p")?.textContent;
      if (text) heard.add(text);
      requestAnimationFrame(look);
    };
    look();
  });
const heard = (p) => p.evaluate(() => [...window.heard]);
// A browser where jobs were saved without an account
async function guest(cloud, jobs, more) {
  const p = await cloud.device();
  await p.evaluate(
    (r) => localStorage.setItem("bloom-v1", JSON.stringify(r)),
    record(jobs, more),
  );
  await p.reload();
  return p;
}
async function signIn(p) {
  await p.press("Settings");
  await p.press("Sign in with Google");
}
const synced = (p) => p.getByText("Synced with Firebase").waitFor();
const toast = (p) => p.locator(".toast").textContent();

// Everything goes along: rounds, files, resume, name and goal
async function all(cloud) {
  const p = await guest(cloud, [], { name: "Anna", goal: 5 });
  await p.press("Add application");
  await p.fill("[name=company]", "Acme");
  await p.fill("[name=role]", "Engineer");
  await p.getByText("Job details").click();
  await p.getByLabel("Add resume").setInputFiles({
    name: "me.txt",
    mimeType: "text/plain",
    buffer: Buffer.alloc(900000, "a"),
  });
  await p.getByRole("button", { name: "Remove me.txt" }).waitFor();
  await p.locator("form .primary").click();
  await p.nav("Interviews");
  await p.press("Add interview");
  await p.press("Another company");
  await p.fill("[name=company]", "Beta");
  await p.fill("[name=role]", "Analyst");
  await p.fill("[name=ivDate]", day(3));
  await p.locator("dialog .primary").click();
  const before = await p.saved("bloom-v1");
  assert.deepEqual(names(before.jobs), ["Acme", "Beta"]);
  await p.press("Settings");
  assert.match(await p.locator(".sync").textContent(), /moves to your account/);
  await p.press("Sign in with Google");
  await synced(p);
  assert.match(
    await toast(p),
    /^2 applications moved to your Google account\.View/,
  );
  assert.deepEqual(cloud.data(), before); // exactly what it was
  assert.equal(cloud.doc().revision, 1);
  assert.match(await p.textContent("h1"), /Anna/);
  await until(() => cloud.files.size === 2, "resume in the account");
  assert.equal(await p.saved("bloom-v1"), null);
  await p.press("View");
  assert.deepEqual(await shown(p), ["Acme", "Beta"]);

  // the next visit shows them at once, also before Google has loaded
  let load;
  cloud.google = new Promise((r) => (load = r));
  await p.reload();
  assert.equal(await p.locator(".name").count(), 2);
  assert.match(await p.textContent("footer"), /Connecting to Google/);
  await p.getByLabel("Status for Acme").selectOption("Offer");
  await p.press("Settings"); // stays open once Google answers
  assert.equal(await p.getByRole("button", { name: "Sign out" }).count(), 0);
  load();
  await p.getByRole("button", { name: "Sign out" }).waitFor();
  await p.locator(".sync").getByText("Synced with Firebase").waitFor();
  assert.equal(
    cloud.data().jobs.find((j) => j.company === "Acme").status,
    "Offer",
  );
  assert.equal(cloud.writes, 2);
  assert.equal(await p.locator(".toast").count(), 0);

  // signed out: a note says where they are, and one press brings them back
  await p.press("Sign out");
  await p.getByText("Your applications are in your Google account.").waitFor();
  assert.equal(await p.locator(".name").count(), 0);
  await p.reload();
  await p.getByText("Your applications are in your Google account.").waitFor();
  await p.nav("Applications");
  await p.press("Board");
  await p.press("Sign in to see them");
  await synced(p);
  assert.equal(await p.locator(".name").count(), 2);
  assert.equal(cloud.writes, 2);

  // another person's account on this computer gets none of it
  await p.press("Settings");
  await p.press("Sign out");
  await p.evaluate(() => (window.signInAs = "xyz"));
  await listen(p);
  await signIn(p);
  await p.getByText("Ready to sync").waitFor();
  assert.equal(await p.locator(".name").count(), 0);
  await p.getByText("Add your first application to start tracking.").waitFor();
  await until(async () => (await heard(p)).length > 2, "all texts heard");
  assert.deepEqual(await heard(p), [
    "Your applications are in your Google account. Sign in to see them",
    "Loading your applications…",
    "Add your first application to start tracking.",
  ]);
  assert.equal(cloud.doc("xyz"), undefined);
  assert.deepEqual(p.errors, []);
}

// An account that already has jobs keeps them, with its own name and goal
async function joined(cloud) {
  const same = job(3, "Same"),
    old = job(4, "Changed", { notes: "in the account" });
  await cloud.put(
    record([job(1, "Theirs"), same, old], { name: "Ada", goal: 2 }),
  );
  const mine = job(2, "Mine", {
    status: "Interview",
    rounds: [{ rid: "first", ivDate: day(2) }],
  });
  const other = { ...old, notes: "in this browser" },
    sample = job(9, "Sample", { sample: true });
  const p = await guest(cloud, [mine, same, other, sample], { name: "Anna" });
  cloud.readWait = cloud.wait = 300;
  await listen(p);
  await signIn(p);
  await p.locator(".toast").waitFor();
  assert.deepEqual(await heard(p), ["Loading your applications…"]);
  cloud.readWait = cloud.wait = 0;
  assert.match(await toast(p), /^1 application moved to your Google account\./);
  const { jobs, name, goal } = cloud.data();
  assert.deepEqual([name, goal, cloud.doc().revision], ["Ada", 2, 2]);
  assert.deepEqual(jobs, [mine, job(1, "Theirs"), same, old]);
  // neither version of a job that differs is thrown away, and samples stay out
  assert.deepEqual((await p.saved("bloom-v1")).jobs, [other, sample]);
  await p.reload();
  await synced(p);
  assert.equal(await p.locator(".name").count(), 4);
  assert.equal(cloud.writes, 1);

  // a second device with its own jobs adds them, and the first one sees that
  const q = await guest(cloud, [job(7, "Phone")]);
  await signIn(q);
  await q.locator(".toast").waitFor();
  await p.locator(".name", { hasText: "Phone" }).waitFor();
  assert.equal(cloud.data().jobs.length, 5);
  assert.deepEqual([...p.errors, ...q.errors], []);
}

// Saving fails: nothing leaves this browser, and trying again works
async function refused(cloud) {
  const p = await guest(cloud, [job(1, "Acme")]);
  cloud.refuse = "resource-exhausted";
  await signIn(p);
  await p.locator(".toast").waitFor();
  assert.match(await toast(p), /couldn’t move.*still saved in this browser/);
  await p.getByText("Upload failed (resource-exhausted)").waitFor();
  assert.equal((await p.saved("bloom-v1")).jobs.length, 1);
  assert.equal(cloud.doc(), undefined);
  cloud.refuse = "";
  await p.locator(".toast").getByRole("button", { name: "Settings" }).click();
  await p.press("Retry connection");
  await p.locator(".sync").getByText("Synced with Firebase").waitFor();
  await p.press("Close");
  assert.match(await toast(p), /^1 application moved/);
  assert.equal(await p.locator(".name").count(), 1);
  assert.equal(await p.saved("bloom-v1"), null);
  assert.equal(cloud.data().jobs.length, 1);

  // an account without room is left alone
  const full = await guest(cloud, [job(2, "Long", { notes: "x".repeat(9e5) })]);
  await cloud.put(record([job(1, "Acme", { notes: "y".repeat(9e4) })]));
  await signIn(full);
  await full.locator(".toast").waitFor();
  assert.match(await toast(full), /no room.*still saved in this browser/);
  await synced(full);
  assert.equal((await full.saved("bloom-v1")).jobs.length, 1);
  await full.getByLabel("Status for Acme").selectOption("Offer"); // still saves
  await until(() => cloud.data().jobs[0].status === "Offer", "saved");
  assert.deepEqual([...p.errors, ...full.errors], []);
}

// The page is closed before the answer comes back
async function cut(cloud) {
  const p = await guest(cloud, [job(1, "Acme")]);
  cloud.lost = true;
  await signIn(p);
  await until(() => cloud.writes, "sent");
  assert.equal((await p.saved("bloom-v1")).jobs.length, 1); // not confirmed yet
  cloud.lost = false;
  await p.reload();
  await synced(p);
  await p.locator(".name").waitFor();
  assert.equal(await p.locator(".name").count(), 1);
  await until(async () => !(await p.saved("bloom-v1")), "cleared");
  assert.equal(cloud.writes, 1);

  // Google doesn't load: the jobs are there, and a change is sent next time
  cloud.google = false;
  await p.reload();
  await p.getByText("Google unavailable. Reconnect and reload.").waitFor();
  await p.getByLabel("Status for Acme").selectOption("Offer");
  assert.equal(cloud.data().jobs[0].status, "Applied");
  cloud.google = null;
  await p.reload();
  await until(() => cloud.data().jobs[0].status === "Offer", "sent later");
  await synced(p);

  // Google has forgotten the sign-in
  await p.evaluate(() => localStorage.removeItem("fake-user"));
  await p.reload();
  await p.getByText("Your applications are in your Google account.").waitFor();
  assert.equal(await p.locator(".name").count(), 0);
  await p.press("Sign in to see them");
  await p.locator(".name").waitFor();
  assert.equal(cloud.writes, 2);
  assert.deepEqual(p.errors, []);
}

// Two tabs open on the same browser
async function tabs(cloud) {
  const p = await guest(cloud, [job(1, "Acme"), job(2, "Beta")]);
  const q = await cloud.device(null, p.context());
  assert.equal(await q.locator(".name").count(), 2);
  cloud.wait = 300;
  await signIn(p);
  await Promise.all([synced(p), synced(q)]);
  assert.equal(cloud.writes, 1);
  for (const tab of [p, q]) {
    assert.equal(await tab.locator(".name").count(), 2);
    assert.equal(await tab.getByText("Upload failed").count(), 0);
  }
  assert.equal(cloud.data().jobs.length, 2);
  assert.deepEqual([...p.errors, ...q.errors], []);
}

// Changes made while the move is on its way, or waiting from before
async function busy(cloud) {
  const p = await guest(cloud, [job(1, "Acme")], { name: "Anna" });
  cloud.wait = 900;
  await signIn(p);
  await p.getByText("Saving to Firebase…").first().waitFor();
  await p.press("Add application");
  await p.fill("[name=company]", "Quick");
  await p.fill("[name=role]", "Clerk");
  await p.locator("form .primary").click();
  await until(() => cloud.doc()?.revision === 2, "both saved");
  assert.deepEqual(names(cloud.data().jobs), ["Acme", "Quick"]);
  assert.equal(cloud.data().name, "Anna");
  await synced(p);
  assert.equal(await p.locator(".name").count(), 2);
  assert.equal(await p.saved("bloom-v1"), null);

  // unsent changes from last time go first, then the move
  cloud.wait = 0;
  await p.press("Settings");
  await p.press("Sign out");
  await p.getByText("Your applications are in your Google account.").waitFor();
  await p.evaluate(
    ([g]) => {
      const a = JSON.parse(localStorage.getItem("bloom:account:abc"));
      a.data.goal = 3;
      a.dirty = true;
      localStorage.setItem("bloom:account:abc", JSON.stringify(a));
      localStorage.setItem("bloom-v1", JSON.stringify(g));
    },
    [record([job(5, "Later")])],
  );
  await p.reload();
  await signIn(p);
  await p.locator(".toast").waitFor();
  assert.deepEqual(
    [cloud.data().goal, names(cloud.data().jobs)],
    [3, ["Acme", "Later", "Quick"]],
  );

  // with changes on both sides, the move waits for the choice
  await p.press("Settings");
  await p.press("Sign out");
  await p.getByText("Your applications are in your Google account.").waitFor();
  await p.evaluate(
    ([g]) => {
      const a = JSON.parse(localStorage.getItem("bloom:account:abc"));
      a.data.goal = 4;
      a.dirty = true;
      localStorage.setItem("bloom:account:abc", JSON.stringify(a));
      localStorage.setItem("bloom-v1", JSON.stringify(g));
    },
    [record([job(6, "Last")])],
  );
  await cloud.put({ ...cloud.data(), goal: 9 });
  await p.reload();
  await signIn(p);
  await p.getByText("Changes on another device").waitFor();
  assert.equal((await p.saved("bloom-v1")).jobs.length, 1);
  await p.press("Settings");
  p.once("dialog", (d) => d.accept());
  await p.press("Use cloud copy");
  await until(() => cloud.data().jobs.length === 4, "moved after the choice");
  assert.equal(cloud.data().goal, 9);
  await until(async () => !(await p.saved("bloom-v1")), "cleared");
  assert.deepEqual(p.errors, []);
}

const results = await Promise.allSettled(
  [all, joined, refused, cut, tabs, busy].map(async (run) => {
    const cloud = await fakeCloud();
    try {
      await run(cloud);
      console.log("Signing in:", run.name, "passed");
    } catch (e) {
      console.log("Signing in:", run.name, "FAILED", e.stack);
      throw e;
    } finally {
      await cloud.end();
    }
  }),
);
if (results.some((r) => r.status === "rejected")) process.exitCode = 1;
