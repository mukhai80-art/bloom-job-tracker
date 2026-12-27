// Saving to a (pretend) Google account: conflicts, slow saves and files
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fakeCloud, until } from "./fake-cloud.mjs";
const cloud = await fakeCloud();
try {
  const p = await cloud.device();
  const click = p.press;
  await click("Settings");
  await click("Sign in with Google");
  await p.getByText("Ready to sync").waitFor();
  assert.equal(await p.locator(".name").count(), 0);
  assert.match(await p.textContent("h1"), /Eiyra/);
  assert.equal(cloud.writes, 0); // nothing to move, so nothing is saved
  await click("Settings");
  await p.fill("[name=name]", "Anna");
  await click("Save changes");
  await p.getByText("Synced with Firebase").waitFor();
  assert.equal(cloud.data().name, "Anna");
  await p.context().setOffline(true);
  await p.getByText(/Offline ·/).waitFor();
  await click("Settings");
  await p.fill("[name=name]", "Jane");
  await click("Save changes");
  await cloud.put({ name: "Alice", goal: 4, jobs: [] });
  await p.context().setOffline(false);
  await p.getByText("Changes on another device").waitFor();
  await click("Settings");
  p.once("dialog", (d) => d.accept());
  await click("Keep device copy");
  await p.locator(".sync").getByText("Synced with Firebase").waitFor();
  assert.equal(cloud.doc().revision, 3);
  await click("Sign out");
  await p.getByText(/Hello, Eiyra/).waitFor();
  await click("Settings");
  await click("Sign in with Google");
  await p.getByText(/Hello, Jane/).waitFor();

  // editing again while the last change is still being saved
  cloud.wait = 600;
  await click("Add application");
  await p.fill("[name=company]", "Acme");
  await p.fill("[name=role]", "Engineer");
  await p.locator("form .primary").click();
  await p.getByText("Saving to Firebase…").waitFor();
  await p.nav("Applications");
  for (const s of ["Offer", "Saved", "Interview"])
    await p.getByLabel("Status for Acme").selectOption(s);
  await p.getByText("Synced with Firebase").waitFor();
  assert.equal(cloud.data().jobs[0].status, "Interview");
  assert.equal(await p.getByText("Changes on another device").count(), 0);

  // files wait on this device until Firebase allows them, then upload in parts
  cloud.wait = 0;
  cloud.noFiles = true;
  await click("Add details");
  const bytes = Buffer.from(Array.from({ length: 1500000 }, (_, i) => i % 251));
  await p
    .getByLabel("Add file", { exact: true })
    .setInputFiles({ name: "cv.bin", mimeType: "", buffer: bytes });
  await click("Save details");
  await p.nav("Interviews");
  await p.getByText("Only on this device").waitFor();
  assert.equal(cloud.files.size, 0);
  await p.getByText("Synced with Firebase").waitFor();
  assert.equal((await p.saved("bloom:account:abc")).dirty, false);
  cloud.noFiles = false;
  await p.reload();
  await p.nav("Interviews");
  await p.getByText("1.5 MB").waitFor();
  assert.equal(cloud.files.size, 3);

  // a second device gets the job and can open the file
  const q = await cloud.device();
  await q.press("Settings");
  await q.press("Sign in with Google");
  await q.nav("Interviews");
  const [got] = await Promise.all([
    q.waitForEvent("download"),
    q.getByRole("button", { name: /cv\.bin/ }).click(),
  ]);
  assert.equal(got.suggestedFilename(), "cv.bin");
  assert(readFileSync(await got.path()).equals(bytes));

  // removing the file removes it from the account
  await click("Edit");
  await click("Remove cv.bin");
  await click("Save details");
  await until(() => !cloud.files.size, "file gone");

  // the resume of an application is copied too, and opens on the other device
  await p.nav("Applications");
  await p.locator(".name").click();
  await p.press("Edit");
  await p.getByText("Job details").click();
  await p
    .getByLabel("Add resume")
    .setInputFiles({ name: "me.bin", mimeType: "", buffer: bytes });
  await p.getByRole("button", { name: "Remove me.bin" }).waitFor();
  await p.locator("form .primary").click();
  await until(() => cloud.files.size === 3, "resume copied");
  await p.getByText("Synced with Firebase").waitFor();
  await q.nav("Applications");
  await q.locator(".name").click();
  await q.press("Edit");
  const [resume] = await Promise.all([
    q.waitForEvent("download"),
    q.getByRole("button", { name: "me.bin", exact: true }).click(),
  ]);
  assert(readFileSync(await resume.path()).equals(bytes));
  // taken off there, it leaves the account
  await q.getByRole("button", { name: "Remove me.bin" }).click();
  await q.locator("form .primary").click();
  await until(() => !cloud.files.size, "resume gone");
  assert.deepEqual([...p.errors, ...q.errors], []);
  console.log("Simulated sync passed");
} finally {
  await cloud.end();
}
