import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(4000);
  const modules = {
    app: "export const initializeApp=()=>({})",
    auth: `let change
 export const getAuth=()=>({}),onAuthStateChanged=(_,fn)=>{change=fn;fn(null);return ()=>{}},
 signInWithPopup=()=>change({uid:'abc',email:'test@example.org',displayName:'Ada'}),
 signOut=()=>change(null)
 export class GoogleAuthProvider {setCustomParameters(){}}`,
    firestore: `export const getFirestore=()=>({}),doc=(_,path,uid)=>path+'/'+uid
 export function onSnapshot(path,options,fn){
 if(path!=='bloom/abc')throw Error(path)
 window.snapshot=()=>fn({metadata:{},exists:()=>!!window.doc,data:()=>window.doc})
 window.snapshot();return ()=>{}
 }
 export async function setDoc(path,doc){
 if(path!=='bloom/abc'||doc.revision!==(window.doc?.revision||0)+1)throw Error('Bad write')
 window.doc=doc;window.snapshot()
 }`,
  };
  await p.route("https://www.gstatic.com/firebasejs/**", (r) =>
    r.fulfill({
      body: modules[r.request().url().split("firebase-").pop().split(".")[0]],
      contentType: "text/javascript",
      headers: { "Access-Control-Allow-Origin": "*" },
    }),
  );
  await p.goto(process.env.TEST_URL || "http://localhost:3000/");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("Settings");
  await click("Sign in with Google");
  await p.getByText("Ready to sync").waitFor();
  assert.equal(await p.locator(".row strong").count(), 0);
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
  console.log("Simulated sync passed");
} finally {
  await browser.close();
}
