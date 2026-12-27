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
const guestKey = "bloom-v1"; // what is saved without an account
const accountKey = "bloom:account:";
const lastKey = "bloom-user"; // who is signed in
const LIMIT = 950000;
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
  "benefits",
  "travel",
  "reached",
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
        (j.stars != null && ![1, 2, 3, 4, 5].includes(j.stars)) ||
        (j.todo != null &&
          !(
            Array.isArray(j.todo) &&
            j.todo.every(
              (t) =>
                typeof t?.text === "string" && typeof t.done === "boolean",
            )
          )) ||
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

function guestRecord() {
  try {
    return parseBackup(localStorage.getItem(guestKey));
  } catch {
    return null;
  }
}
// After signing out: whether an account used in this browser has applications
export function inAccount() {
  try {
    return Object.keys(localStorage).some(
      (k) =>
        k.startsWith(accountKey) &&
        JSON.parse(localStorage.getItem(k)).data.jobs.length,
    );
  } catch {
    return false;
  }
}

export function useAccount() {
  // Whoever was signed in sees their own jobs at once, not an empty page
  // until Google has answered
  const [state, update] = useState(() => {
    const uid = localStorage.getItem(lastKey);
    return { user: uid ? { uid } : null, message: "Connecting to Google…" };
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
        stop = A.onAuthStateChanged(auth, (user) => {
          try {
            if (user) localStorage.setItem(lastKey, user.uid);
            else localStorage.removeItem(lastKey);
          } catch {} // only saves the wait next time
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
          });
        });
      })
      .catch(() =>
        update((s) => ({
          ...s,
          message: "Google unavailable. Reconnect and reload.",
        })),
      );
    return () => {
      active = false;
      stop?.();
    };
  }, []);
  return state;
}

export function useTracker({ user, F, db, message }, initial, notify) {
  const key = user ? accountKey + user.uid : guestKey;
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
  const busy = useRef(false); // the same, but right at once
  const [settled, settle] = useState(false); // seen what the account and this browser have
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
    if (!user || !F) return;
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
  // Rules only accept the next revision. A stale client must resolve its conflict.
  async function upload(data, saved) {
    const payload = JSON.stringify(data),
      revision = remote.revision + 1;
    busy.current = true;
    send(true);
    try {
      await F.setDoc(F.doc(db, "bloom", user.uid), { payload, revision });
      receive((prev) =>
        prev?.revision >= revision ? prev : { data, revision, payload },
      );
      saved(revision);
      return true;
    } catch (e) {
      fail("Upload failed (" + e.code + "). Saved locally.");
    } finally {
      busy.current = false;
      send(false);
    }
  }
  useEffect(() => {
    if (!remote || pending || busy.current || error || !online || conflict)
      return;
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
    if (new Blob([payload]).size >= LIMIT) {
      fail("Cloud size limit reached. Export a backup and shorten your notes.");
      return;
    }
    upload(record.data, (revision) => {
      // Anything changed while saving now builds on the saved version
      const { data } = latest.current;
      store({ data, revision, dirty: JSON.stringify(data) !== payload });
    });
  }, [record, remote, pending, error, online]);

  // Jobs saved before signing in move to the account. They leave this browser's
  // own list only once the cloud has them, so a lost connection can't lose them
  const synced =
    !!remote &&
    !pending &&
    !error &&
    online &&
    !record.dirty &&
    record.revision === remote.revision;
  useEffect(() => {
    if (!synced) return;
    let stale = false;
    async function move() {
      if (stale || latest.current !== record) return; // it runs again after a change
      const guest = guestRecord();
      if (guest?.jobs.length || (guest && !remote.revision)) await add(guest);
      settle(true);
    }
    async function add(guest) {
      // Samples stay behind, and so does another version of a job the account has
      const join = (d) => ({
        ...d,
        // A new account also takes the name and goal
        ...(!remote.revision &&
          d.name === initial.name &&
          d.goal === initial.goal && { name: guest.name, goal: guest.goal }),
        jobs: [
          ...guest.jobs.filter(
            (j) => !j.sample && !d.jobs.some((k) => k.id === j.id),
          ),
          ...d.jobs,
        ],
      });
      const data = join(record.data),
        payload = JSON.stringify(data),
        count = data.jobs.length - record.data.jobs.length;
      const clear = () => {
        const there = new Set(data.jobs.map((j) => JSON.stringify(j)));
        const left = guestRecord() || guest;
        const jobs = left.jobs.filter((j) => !there.has(JSON.stringify(j)));
        // With nothing left, the name goes too, or the next person would get it
        if (jobs.length)
          localStorage.setItem(guestKey, JSON.stringify({ ...left, jobs }));
        else localStorage.removeItem(guestKey);
      };
      if (payload === JSON.stringify(record.data)) return clear();
      const fits = new Blob([payload]).size < LIMIT;
      if (!fits && settled) return; // already told
      const ok =
        fits &&
        (await upload(data, (revision) => {
          clear();
          const late = join(latest.current.data);
          store({
            data: late,
            revision,
            dirty: JSON.stringify(late) !== payload,
          });
        }));
      if (!count) return;
      if (ok)
        notify(
          (count > 1 ? count + " applications" : "1 application") +
            " moved to your Google account.",
          true,
        );
      else
        notify(
          (fits
            ? "Your applications couldn’t move to your account yet."
            : "Your account has no room for these applications.") +
            " They are still saved in this browser.",
        );
    }
    // Two open tabs take turns
    if (navigator.locks) navigator.locks.request("bloom-move", move);
    else move();
    return () => {
      stale = true;
    };
  }, [synced, record, remote]);
  const loading = "Loading your applications…";
  const status = !user
    ? "Saved in this browser"
    : !online
      ? "Offline · saved locally"
      : conflict
        ? "Changes on another device"
        : error ||
          (!remote
            ? message || loading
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
    // What to say in an empty list until it is certain that it is empty
    note:
      !user || settled
        ? ""
        : remote && online && !error && !conflict
          ? loading
          : status,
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
