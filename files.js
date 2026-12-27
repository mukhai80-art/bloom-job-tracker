import { useEffect, useRef, useState } from "react";
// Files are kept in this browser first. When signed in they are also copied to
// bloom/{uid}/files in pieces, because one Firestore record holds under 1 MB.
const PART = 700000;
const MAX_FILE = 5000000;
const inline = /^(application\/pdf|image\/(png|jpeg|gif|webp)|text\/plain)$/;

function local(mode, run) {
  return new Promise((done, fail) => {
    const open = indexedDB.open("bloom-files", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("files", mode);
      const request = run(tx.objectStore("files"));
      tx.oncomplete = () => {
        db.close();
        done(request.result);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        fail(tx.error);
      };
    };
  });
}
const read = (id) => local("readonly", (s) => s.get(id));
const write = (id, value) => local("readwrite", (s) => s.put(value, id));
const erase = (id) => local("readwrite", (s) => s.delete(id));

async function keepFile(file) {
  const id = crypto.randomUUID();
  await write(id, { bytes: await file.arrayBuffer(), sent: "" });
  return { id, name: file.name, size: file.size, type: file.type };
}
const forgetFile = (id) => erase(id).catch(() => {});
export const fileProblem = (file) =>
  file.size > MAX_FILE
    ? file.name + " is over 5 MB."
    : file.size
      ? ""
      : file.name + " is empty.";
// Every file the jobs use, once each: one resume can belong to several jobs
export const filesOf = (jobs) => [
  ...new Map(
    jobs
      .flatMap((j) => [...(j.files || []), ...(j.cv ? [j.cv] : [])])
      .map((f) => [f.id, f]),
  ).values(),
];
// Files picked in a form but never saved are not left behind in the browser
export function useFresh() {
  const ids = useRef([]),
    open = useRef(true);
  useEffect(
    () => () => {
      open.current = false;
      ids.current.forEach(forgetFile);
    },
    [],
  );
  return {
    async add(file) {
      const item = await keepFile(file);
      if (open.current) ids.current.push(item.id);
      else forgetFile(item.id);
      return item;
    },
    keep(list) {
      ids.current
        .filter((id) => !list.some((f) => f.id === id))
        .forEach(forgetFile);
      ids.current = [];
    },
  };
}

const parts = ({ user, F, db }, file) =>
  Array.from({ length: Math.ceil(file.size / PART) }, (_, i) =>
    F.doc(db, "bloom", user.uid, "files", file.id + "_" + i),
  );
async function upload(cloud, file, bytes) {
  let i = 0;
  for (const ref of parts(cloud, file)) {
    const piece = new Uint8Array(bytes.slice(i * PART, ++i * PART));
    await cloud.F.setDoc(ref, { data: cloud.F.Bytes.fromUint8Array(piece) });
  }
}
async function download(cloud, file) {
  const out = new Uint8Array(file.size);
  let at = 0;
  for (const ref of parts(cloud, file)) {
    const snap = await cloud.F.getDocFromServer(ref);
    if (!snap.exists()) throw Error("missing");
    const piece = snap.data().data.toUint8Array();
    out.set(piece, at);
    at += piece.length;
  }
  if (at !== file.size) throw Error("missing");
  return out.buffer;
}

export function useFiles(cloud, jobs) {
  const { user } = cloud;
  const [state, set] = useState({}); // id -> here | sending | sent | away
  const [wake, nudge] = useState(0);
  const busy = useRef(new Set());
  const refused = useRef(false);
  const mark = (id, value) =>
    set((s) => (s[id] === value ? s : { ...s, [id]: value }));
  const files = filesOf(jobs);
  const list = files.map((f) => f.id).join();
  useEffect(() => {
    const again = () => nudge((n) => n + 1);
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, []);
  useEffect(() => {
    let active = true;
    (async () => {
      for (const file of files) {
        if (!active || busy.current.has(file.id)) continue;
        const kept = await read(file.id).catch(() => null);
        if (!kept) mark(file.id, "away");
        else if (!user) mark(file.id, "here");
        else if (kept.sent === user.uid) mark(file.id, "sent");
        else if (!cloud.F || refused.current || !navigator.onLine)
          mark(file.id, "here");
        else {
          busy.current.add(file.id);
          mark(file.id, "sending");
          try {
            await upload(cloud, file, kept.bytes);
            await write(file.id, { ...kept, sent: user.uid });
            mark(file.id, "sent");
          } catch (e) {
            if (e.code === "permission-denied") refused.current = true;
            mark(file.id, "here");
          }
          busy.current.delete(file.id);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [list, user, wake]);

  async function open(file) {
    const view = inline.test(file.type);
    const tab = view ? window.open("", "_blank") : null; // before waiting, or it is blocked as a pop-up
    try {
      let bytes = (await read(file.id).catch(() => null))?.bytes;
      if (!bytes && user) {
        bytes = await download(cloud, file);
        await write(file.id, { bytes, sent: user.uid }).catch(() => {});
        mark(file.id, "sent");
      }
      if (!bytes) throw Error("missing");
      const url = URL.createObjectURL(
        new Blob([bytes], {
          type: view ? file.type : "application/octet-stream",
        }),
      );
      if (tab) tab.location = url;
      else {
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      tab?.close();
      alert(
        user
          ? "This file is not in your account yet. Open Bloom on the device where you added it and wait for it to upload."
          : "This file is saved on another device. Sign in with Google to open it here.",
      );
    }
  }
  function remove(list) {
    for (const file of list || []) {
      forgetFile(file.id);
      if (user && cloud.F)
        for (const ref of parts(cloud, file))
          cloud.F.deleteDoc(ref).catch(() => {});
    }
  }
  return { state, open, remove, signedIn: !!user };
}
export const fileSize = (n) =>
  n < 1000000
    ? Math.max(1, Math.round(n / 1000)) + " KB"
    : (n / 1000000).toFixed(1) + " MB";
