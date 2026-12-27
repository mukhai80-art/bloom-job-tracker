const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCmVLVK74EPQpDNBEYdbTYgHW5j9EZ4y0c",
  authDomain: "pocket-money-tracker-a8d31.firebaseapp.com",
  projectId: "pocket-money-tracker-a8d31",
  storageBucket: "pocket-money-tracker-a8d31.firebasestorage.app",
  messagingSenderId: "186004389768",
  appId: "1:186004389768:web:1d249752283e98b18c443d",
};
import { useEffect, useRef, useState } from "react";
const sdk = "https://www.gstatic.com/firebasejs/13.5.1/firebase-";
const guestKey = "bloom-v1";
const round = ["ivTime", "ivType", "ivWhere", "ivWho", "prep"];
const words = [
  "url",
  "notes",
  "action",
  "about",
  "followed",
  "salary",
  "place",
  "mode",
  "cName",
  "cEmail",
  "cPhone",
  ...round,
];
const texts = (o, keys) =>
  keys.every((k) => o[k] == null || typeof o[k] === "string");
const validFile = (f) =>
  /^[\w-]{1,60}$/.test(f?.id) &&
  typeof f.name === "string" &&
  typeof f.type === "string" &&
  Number.isSafeInteger(f.size) &&
  f.size > 0 &&
  f.size <= 5000000;
export function parseBackup(raw) {
  const d = JSON.parse(raw);
  const validDate = (s) =>
    typeof s === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s));
  if (
    typeof d?.name !== "string" ||
    !d.name.trim() ||
    !Number.isInteger(d.goal) ||
    d.goal < 1 ||
    !Array.isArray(d.jobs) ||
    new Set(d.jobs.map((j) => j.id)).size !== d.jobs.length ||
    d.jobs.some(
      (j) =>
        !Number.isSafeInteger(j.id) ||
        typeof j.company !== "string" ||
        typeof j.role !== "string" ||
        !validDate(j.day) ||
        (j.next && !validDate(j.next)) ||
        ![
          "Applied",
          "Interview",
          "Done",
          "Rejected",
          "Offer",
          "Saved",
        ].includes(j.status) ||
        (j.ivDate && !validDate(j.ivDate)) ||
        (j.closing && !validDate(j.closing)) ||
        !texts(j, words) ||
        (j.follows != null && !Number.isSafeInteger(j.follows)) ||
        (j.cv != null && !validFile(j.cv)) ||
        (j.rounds != null &&
          !(
            Array.isArray(j.rounds) &&
            new Set(j.rounds.map((r) => r?.rid)).size === j.rounds.length &&
            j.rounds.every(
              (r) =>
                typeof r?.rid === "string" &&
                (!r.ivDate || validDate(r.ivDate)) &&
                texts(r, ["ivName", "went", ...round]),
            )
          )) ||
        (j.url && !/^https?:\/\//i.test(j.url)) ||
        (j.links != null &&
          !(
            Array.isArray(j.links) &&
            j.links.every(
              (l) =>
                typeof l?.name === "string" &&
                typeof l.url === "string" &&
                /^https?:\/\//i.test(l.url),
            )
          )) ||
        (j.files != null &&
          !(Array.isArray(j.files) && j.files.every(validFile))),
    )
  )
    throw Error("Invalid Bloom backup");
  return d;
}

export function useAccount() {
  const [state, update] = useState({
    user: null,
    message: "Connecting to Google…",
  });
  useEffect(() => {
    let active = true,
      stop;
    const load = (k) => import(/* @vite-ignore */ sdk + k + ".js");
    Promise.all(["app", "auth", "firestore"].map(load))
      .then(([app, A, F]) => {
        if (!active) return;
        const project = app.initializeApp(FIREBASE_CONFIG, "bloom");
        const auth = A.getAuth(project),
          db = F.getFirestore(project);
        stop = A.onAuthStateChanged(auth, (user) =>
          update({
            user,
            F,
            db,
            async toggle() {
              try {
                if (user) return await A.signOut(auth);
                const provider = new A.GoogleAuthProvider();
                provider.setCustomParameters({ prompt: "select_account" });
                await A.signInWithPopup(auth, provider);
              } catch (e) {
                alert("Google account change failed. " + e.code);
              }
            },
          }),
        );
      })
      .catch(() =>
        update({
          user: null,
          message: "Google unavailable. Reconnect and reload.",
        }),
      );
    return () => {
      active = false;
      stop?.();
    };
  }, []);
  return state;
}

export function useTracker({ user, F, db }, initial) {
  const key = user ? "bloom:account:" + user.uid : guestKey;
  const [record, set] = useState(() => {
    const raw = localStorage.getItem(key);
    if (!user) return { data: raw ? parseBackup(raw) : initial };
    return raw ? JSON.parse(raw) : { data: initial, revision: 0, dirty: false };
  });
  const latest = useRef(record);
  latest.current = record;
  const [remote, receive] = useState(null);
  const [error, fail] = useState("");
  const [retry, reconnect] = useState(0);
  const [pending, send] = useState(false);
  const [online, network] = useState(navigator.onLine);
  useEffect(() => {
    const refresh = () => network(navigator.onLine);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    return () => {
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
    };
  }, []);
  function store(next) {
    try {
      localStorage.setItem(key, JSON.stringify(user ? next : next.data));
      latest.current = next;
      set(next);
      return true;
    } catch {
      alert("Unable to save. Check browser storage and try again.");
      return false;
    }
  }
  useEffect(() => {
    if (!user) return;
    return F.onSnapshot(
      F.doc(db, "bloom", user.uid),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
        try {
          if (snap.exists()) {
            const { payload, revision } = snap.data();
            receive({ data: parseBackup(payload), payload, revision });
          } else receive({ data: initial, revision: 0 });
        } catch {
          fail("Invalid cloud record. Sync paused.");
        }
      },
      (e) =>
        fail(
          "Cloud unavailable (" + e.code + "). Changes stay on this device.",
        ),
    );
  }, [user, retry]);
  const conflict =
    !pending &&
    remote &&
    record.dirty &&
    remote.revision !== record.revision &&
    remote.payload !== JSON.stringify(record.data);
  useEffect(() => {
    if (!remote || pending || error || !online || conflict) return;
    const payload = JSON.stringify(record.data);
    if (!record.dirty || payload === remote.payload) {
      if (
        record.dirty ||
        record.revision !== remote.revision ||
        (remote.payload && payload !== remote.payload)
      )
        store({ data: remote.data, revision: remote.revision, dirty: false });
      return;
    }
    if (new Blob([payload]).size >= 950000) {
      fail("Cloud size limit reached. Export a backup and shorten your notes.");
      return;
    }
    // Rules only accept the next revision. A stale client must resolve its conflict.
    const revision = remote.revision + 1;
    send(true);
    F.setDoc(F.doc(db, "bloom", user.uid), { payload, revision })
      .then(() => {
        receive((prev) =>
          prev.revision < revision
            ? { data: record.data, revision, payload }
            : prev,
        );
        // Anything changed while saving now builds on the saved version
        const { data } = latest.current;
        store({ data, revision, dirty: JSON.stringify(data) !== payload });
      })
      .catch((e) => fail("Upload failed (" + e.code + "). Saved locally."))
      .finally(() => send(false));
  }, [record, remote, pending, error, online]);
  const status = !user
    ? "Saved in this browser"
    : !online
      ? "Offline · saved locally"
      : conflict
        ? "Changes on another device"
        : error ||
          (!remote
            ? "Waiting for Firebase…"
            : pending || record.dirty
              ? "Saving to Firebase…"
              : remote.revision
                ? "Synced with Firebase"
                : "Ready to sync");
  function resolve(cloud) {
    if (
      !confirm(
        cloud
          ? "Replace this local copy with the cloud version?"
          : "Replace the cloud version with this device’s copy?",
      )
    )
      return;
    store({
      data: cloud ? remote.data : record.data,
      revision: remote.revision,
      dirty: !cloud,
    });
    fail("");
  }
  return {
    data: record.data,
    now: () => latest.current.data, // also right in buttons drawn before the last change
    status,
    conflict,
    resolve,
    pending,
    dirty: record.dirty,
    retry: error
      ? () => {
          receive(null);
          fail("");
          reconnect((n) => n + 1);
        }
      : null,
    persist: (data) => store({ ...latest.current, data, dirty: !!user }),
  };
}
