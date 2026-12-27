// A pretend Google sign-in and Firestore for the tests. Every page opened with
// device() talks to the same server, which keeps to the published rules
import { chromium } from "playwright";
export const day = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
const modules = {
  app: "export const initializeApp=()=>({})",
  // Like the real one: stays signed in after a reload, and in every open tab
  auth: `
 const now=()=>{const uid=localStorage.getItem('fake-user');return uid?{uid,email:uid+'@example.org'}:null}
 let change
 const go=(uid)=>{uid?localStorage.setItem('fake-user',uid):localStorage.removeItem('fake-user');change(now())}
 export const getAuth=()=>({}),
 onAuthStateChanged=(_,fn)=>{change=fn;setTimeout(()=>fn(now()));addEventListener('storage',e=>{if(e.key==='fake-user')fn(now())});return ()=>{}},
 signInWithPopup=async()=>go(window.signInAs||'abc'),
 signOut=async()=>go()
 export class GoogleAuthProvider {setCustomParameters(){}}`,
  firestore: `
 const heard=new Map(),snap=(doc)=>({metadata:{},exists:()=>!!doc,data:()=>doc})
 window.hear=(path,doc)=>heard.get(path)?.forEach(fn=>fn(snap(doc)))
 const fail=(code)=>{if(code)throw Object.assign(Error(code),{code})}
 export const getFirestore=()=>({}),doc=(_,...path)=>path.join('/')
 export class Bytes{constructor(b){this.b=b}static fromUint8Array(b){return new Bytes([...b])}toUint8Array(){return new Uint8Array(this.b)}}
 export async function getDocFromServer(path){const b=await window.cloudRead(path);return {exists:()=>!!b,data:()=>({data:new Bytes(b)})}}
 export async function deleteDoc(path){fail(await window.cloudWrite(path,null))}
 export async function setDoc(path,doc){fail(await window.cloudWrite(path,doc.data?doc.data.b:doc))}
 export function onSnapshot(path,options,fn){
 if(!heard.has(path))heard.set(path,new Set())
 heard.get(path).add(fn)
 window.cloudRead(path).then(doc=>heard.get(path).has(fn)&&fn(snap(doc)))
 return ()=>heard.get(path).delete(fn)
 }`,
};
export async function fakeCloud() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const records = new Map(); // bloom/abc -> {payload, revision}
  const files = new Map(); // bloom/abc/files/x_0 -> bytes
  const pages = new Set();
  const cloud = {
    files,
    wait: 0, // how long saving takes
    readWait: 0,
    refuse: "", // an error code for the next saves
    noFiles: false,
    lost: false, // saves arrive, but the answer never does
    google: null, // a promise to wait for before Google loads. False: it doesn't load
    writes: 0,
    doc: (uid = "abc") => records.get("bloom/" + uid),
    data: (uid) => JSON.parse(cloud.doc(uid).payload),
    // as if another device had saved
    async put(data, uid = "abc") {
      const revision = (cloud.doc(uid)?.revision || 0) + 1;
      await save("bloom/" + uid, { payload: JSON.stringify(data), revision });
    },
    async device(options, inside) {
      const context = inside || (await browser.newContext(options));
      const p = await context.newPage();
      p.setDefaultTimeout(5000);
      p.setDefaultNavigationTimeout(20000);
      p.errors = [];
      p.on("pageerror", (e) => p.errors.push(e.message));
      await p.exposeFunction("cloudRead", async (path) => {
        if (cloud.readWait)
          await new Promise((r) => setTimeout(r, cloud.readWait));
        return files.get(path) || records.get(path);
      });
      await p.exposeFunction("cloudWrite", write);
      await p.route("https://www.gstatic.com/firebasejs/**", async (r) => {
        if (cloud.google) await cloud.google;
        if (cloud.google === false) return r.abort();
        const name = r.request().url().split("firebase-").pop().split(".")[0];
        await r
          .fulfill({
            body: modules[name],
            contentType: "text/javascript",
            headers: { "Access-Control-Allow-Origin": "*" },
          })
          .catch(() => {});
      });
      pages.add(p);
      p.on("close", () => pages.delete(p));
      p.start = () => p.goto(process.env.TEST_URL || "http://localhost:3000/");
      p.press = (name, at = p) =>
        at.getByRole("button", { name, exact: true }).click();
      p.nav = (name) => p.locator("nav").getByRole("button", { name }).click();
      p.saved = (key) =>
        p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
      await p.start();
      return p;
    },
    end: () => browser.close(),
  };
  async function save(path, doc) {
    records.set(path, doc);
    for (const p of pages)
      await p
        .evaluate(([path, doc]) => window.hear?.(path, doc), [path, doc])
        .catch(() => {});
  }
  async function write(path, value) {
    const [, , kind, part] = path.split("/");
    if (kind) {
      if (kind !== "files" || !/^[\w-]+_\d+$/.test(part)) throw Error(path);
      if (cloud.noFiles || value?.length > 700000) return "permission-denied";
      value ? files.set(path, value) : files.delete(path);
      return;
    }
    if (cloud.wait) await new Promise((r) => setTimeout(r, cloud.wait));
    if (cloud.refuse) return cloud.refuse;
    if (
      value.revision !== (records.get(path)?.revision || 0) + 1 ||
      typeof value.payload !== "string" ||
      value.payload.length >= 950000 ||
      Object.keys(value).length !== 2
    )
      return "permission-denied";
    cloud.writes++;
    if (cloud.lost) {
      records.set(path, value);
      return new Promise(() => {});
    }
    await save(path, value);
  }
  return cloud;
}
export async function until(check, what) {
  for (let i = 0; i < 80; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw Error("Never happened: " + (what || check));
}
