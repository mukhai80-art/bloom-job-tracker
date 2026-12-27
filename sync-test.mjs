import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const modules = {
    app: "export const initializeApp=()=>({})",
    auth: `let change
 export const getAuth=()=>({}),onAuthStateChanged=(_,fn)=>{change=fn;fn(null);return ()=>{}},
 signInWithPopup=()=>change({uid:'abc',email:'test@example.org',displayName:'Ada'}),
 signOut=()=>change(null)
 export class GoogleAuthProvider {setCustomParameters(){}}`,
    firestore: `export const getFirestore=()=>({}),doc=(_,...path)=>path.join('/')
 export class Bytes{constructor(b){this.b=b}static fromUint8Array(b){return new Bytes([...b])}toUint8Array(){return new Uint8Array(this.b)}}
 const part=/^bloom\\/abc\\/files\\/[\\w-]+_\\d+$/
 export async function getDocFromServer(path){if(!part.test(path))throw Error(path);const b=await window.cloudGet(path);return {exists:()=>!!b,data:()=>({data:new Bytes(b)})}}
 export async function deleteDoc(path){await window.cloudSet(path,null)}
 export function onSnapshot(path,options,fn){
 if(path!=='bloom/abc')throw Error(path)
 window.snapshot=()=>fn({metadata:{},exists:()=>!!window.doc,data:()=>window.doc})
 window.snapshot();return ()=>{}
 }
 export async function setDoc(path,doc){
 if(part.test(path)){if(window.noFiles)throw Object.assign(Error('no'),{code:'permission-denied'});if(doc.data.b.length>700000)throw Error('big');return window.cloudSet(path,doc.data.b)}
 if(window.slow)await new Promise(r=>setTimeout(r,600))
 if(path!=='bloom/abc'||doc.revision!==(window.doc?.revision||0)+1)throw Error('Bad write')
 window.doc=doc;window.snapshot()
 }`,
  };
  const cloud = new Map();
  async function device() {
    const p = await (await browser.newContext()).newPage();
    p.setDefaultTimeout(5000);
    await p.exposeFunction("cloudGet", (k) => cloud.get(k));
    await p.exposeFunction("cloudSet", (k, v) => {
      v ? cloud.set(k, v) : cloud.delete(k);
    });
    await p.route("https://www.gstatic.com/firebasejs/**", (r) =>
      r.fulfill({
        body: modules[r.request().url().split("firebase-").pop().split(".")[0]],
        contentType: "text/javascript",
        headers: { "Access-Control-Allow-Origin": "*" },
      }),
    );
    await p.goto(process.env.TEST_URL || "http://localhost:3000/");
    return p;
  }
  const p = await device();
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("Settings");
  await click("Sign in with Google");
  await p.getByText("Ready to sync").waitFor();
  assert.equal(await p.locator(".name").count(), 0);
  assert.match(await p.textContent("h1"), /Eiyra/);
  await click("Settings");
  await p.fill("[name=name]", "Anna");
  await click("Save changes");
  await p.getByText("Synced with Firebase").waitFor();
  assert.equal(
    await p.evaluate(() => JSON.parse(window.doc.payload).name),
    "Anna",
  );
  await p.context().setOffline(true);
  await p.getByText(/Offline ·/).waitFor();
  await click("Settings");
  await p.fill("[name=name]", "Jane");
  await click("Save changes");
  await p.evaluate(() => {
    window.doc = {
      revision: 2,
      payload: JSON.stringify({ name: "Alice", goal: 4, jobs: [] }),
    };
    window.snapshot();
  });
  await p.context().setOffline(false);
  await p.getByText("Changes on another device").waitFor();
  await click("Settings");
  p.once("dialog", (d) => d.accept());
  await click("Keep device copy");
  await p.locator(".sync").getByText("Synced with Firebase").waitFor();
  assert.equal(await p.evaluate(() => window.doc.revision), 3);
  await click("Sign out");
  await p.getByText(/Hello, Eiyra/).waitFor();
  await click("Settings");
  await click("Sign in with Google");
  await p.getByText(/Hello, Jane/).waitFor();

  // editing again while the last change is still being saved
  await p.keyboard.press("Escape");
  const nav = (q, name) =>
    q.locator("nav").getByRole("button", { name }).click();
  await p.evaluate(() => (window.slow = true));
  await click("Add application");
  await p.fill("[name=company]", "Acme");
  await p.fill("[name=role]", "Engineer");
  await p.locator("form .primary").click();
  await p.getByText("Saving to Firebase…").waitFor();
  await nav(p, "Applications");
  for (const s of ["Offer", "Saved", "Interview"])
    await p.getByLabel("Status for Acme").selectOption(s);
  await p.getByText("Synced with Firebase").waitFor();
  const saved = () => p.evaluate(() => JSON.parse(window.doc.payload));
  assert.equal((await saved()).jobs[0].status, "Interview");
  assert.equal(await p.getByText("Changes on another device").count(), 0);

  // files wait on this device until Firebase allows them, then upload in parts
  await p.evaluate(() => {
    window.slow = false;
    window.noFiles = true;
  });
  await click("Add details");
  const bytes = Buffer.from(Array.from({ length: 1500000 }, (_, i) => i % 251));
  await p
    .getByLabel("Add file", { exact: true })
    .setInputFiles({ name: "cv.bin", mimeType: "", buffer: bytes });
  await click("Save details");
  await nav(p, "Interviews");
  await p.getByText("Only on this device").waitFor();
  assert.equal(cloud.size, 0);
  await p.getByText("Synced with Firebase").waitFor();
  const { doc, account } = await p.evaluate(() => ({
    doc: window.doc,
    account: localStorage.getItem("bloom:account:abc"),
  }));
  assert.equal(JSON.parse(account).dirty, false);
  await p.reload();
  await p.evaluate((d) => {
    window.doc = d;
  }, doc);
  await click("Settings");
  await click("Sign in with Google");
  await p.keyboard.press("Escape");
  await nav(p, "Interviews");
  await p.getByText("1.5 MB").waitFor();
  assert.equal(cloud.size, 3);

  // a second device gets the job and can open the file
  const q = await device();
  await q.evaluate((d) => (window.doc = d), doc);
  await nav(q, "Interviews");
  await q.getByRole("button", { name: "Settings", exact: true }).click();
  await q.getByRole("button", { name: "Sign in with Google" }).click();
  await q.keyboard.press("Escape");
  await nav(q, "Interviews");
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
  for (let i = 0; i < 40 && cloud.size; i++) await p.waitForTimeout(50);
  assert.equal(cloud.size, 0);

  // the resume of an application is copied too, and opens on the other device
  await nav(p, "Applications");
  await p.locator(".name").click();
  await p.getByText("Job details").click();
  await p
    .getByLabel("Add resume")
    .setInputFiles({ name: "me.bin", mimeType: "", buffer: bytes });
  await p.getByRole("button", { name: "Remove me.bin" }).waitFor();
  await p.locator("form .primary").click();
  for (let i = 0; i < 40 && cloud.size < 3; i++) await p.waitForTimeout(50);
  assert.equal(cloud.size, 3);
  await p.getByText("Synced with Firebase").waitFor();
  await q.evaluate(
    (d) => {
      window.doc = d;
      window.snapshot();
    },
    await p.evaluate(() => window.doc),
  );
  await nav(q, "Applications");
  await q.locator(".name").click();
  const [resume] = await Promise.all([
    q.waitForEvent("download"),
    q.getByRole("button", { name: "me.bin", exact: true }).click(),
  ]);
  assert(readFileSync(await resume.path()).equals(bytes));
  // taken off there, it leaves the account
  await q.getByRole("button", { name: "Remove me.bin" }).click();
  await q.locator("form .primary").click();
  for (let i = 0; i < 40 && cloud.size; i++) await q.waitForTimeout(50);
  assert.equal(cloud.size, 0);
  console.log("Simulated sync passed");
} finally {
  await browser.close();
}
