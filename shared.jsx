import React from "react";
import { Bell, BellPlus, Star } from "lucide-react";

export const date = (offset = 0, base = new Date()) => {
  let d = new Date(base);
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
export const fmt = (v, options = { month: "short", day: "numeric" }) =>
  new Date(v + "T12:00").toLocaleDateString("en-US", options);
export const clock = (t) =>
  t &&
  new Date("2000-01-01T" + t).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
export const daysAway = (day) =>
  Math.round((Date.parse(day) - Date.parse(date())) / 864e5);
export function relative(day) {
  const n = daysAway(day);
  if (!n) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return n > 0 ? "In " + n + " days" : -n + " days ago";
}
export const stages = [
  "Applied",
  "Interview",
  "Offer",
  "Done",
  "Rejected",
  "Saved",
];

// An interview can have several rounds, each with its own date, people and notes.
// What was saved before rounds existed counts as the first one
const blank = {
  ivName: "",
  ivDate: "",
  ivTime: "",
  ivType: "",
  ivWhere: "",
  ivWho: "",
  prep: "",
  went: "",
  over: false,
};
const older = ["ivDate", "ivTime", "ivType", "ivWhere", "ivWho", "prep"];
const at = (r) => (r.ivDate ? r.ivDate + (r.ivTime || "") : r.over ? "" : "9");
export const roundsOf = (j) =>
  (j.rounds?.length
    ? [...j.rounds]
    : [
        {
          rid: "first",
          ...Object.fromEntries(older.map((k) => [k, j[k] || ""])),
        },
      ]
  ).sort((a, b) => at(a).localeCompare(at(b)));
// What to save. The older fields are dropped, or there would be two versions
export const setRounds = (rounds) => ({
  rounds,
  ...Object.fromEntries(older.map((k) => [k, undefined])),
});
// An hour after it started, or after its day when it has no time
export const roundOver = (r) =>
  !!r.over ||
  (!!r.ivDate &&
    (r.ivTime
      ? Date.parse(r.ivDate + "T" + r.ivTime) + 36e5 < Date.now()
      : r.ivDate < date()));
// A job with one of its rounds on top. Only for showing, never for saving
export const withRound = (j, r) => ({ ...j, ...blank, ...r });
// On top: the next round, or the last one once all are over
export function current(j) {
  const rounds = roundsOf(j);
  const next = rounds.find(
    (r) => !roundOver(r) && (r.ivDate || j.status !== "Done"),
  );
  return withRound(
    { ...j, rounds },
    next || rounds.findLast(roundOver) || rounds[0],
  );
}
export const roundTitle = (j) => {
  const rounds = roundsOf(j);
  const n = rounds.findIndex((r) => r.rid === j.rid) + 1;
  return [rounds.length > 1 && "Round " + n, j.ivName]
    .filter(Boolean)
    .join(" · ");
};

// An interview kept as a reminder, from before the Interviews page existed
export const isInterview = (j) =>
  /interview/i.test(j.action || "") && !roundsOf(j).some((r) => r.ivDate);
// Belongs on the Interviews page. A finished one without a date stays there too
export const hasInterview = (j) =>
  j.status === "Interview" ||
  roundsOf(j).some((r) => r.ivDate) ||
  (j.status === "Done" && !!j.interviewed);
// Nothing more to do, so its reminders stay quiet
export const isClosed = (j) =>
  j.status === "Rejected" || (j.status === "Done" && !hasInterview(j));
const ended = (status) => ["Done", "Rejected"].includes(status);
// 2: got an offer, 1: got an interview. Also right after it was closed
export function reached(j) {
  const stage = ended(j.status) ? j.reached : j.status;
  if (stage === "Offer") return 2;
  return stage === "Interview" ||
    (j.status === "Done" && j.interviewed) ||
    roundsOf(j).some((r) => r.ivDate)
    ? 1
    : 0;
}
export function statusChange(j, status) {
  if (status === j.status) return { status };
  // Closing a job remembers how far it got, opening it again forgets that
  const far = ended(j.status) ? j.reached : j.status;
  const kept = ended(status) && ["Interview", "Offer"].includes(far);
  const change = opened(j, status);
  return kept || j.reached
    ? { ...change, reached: kept ? far : undefined }
    : change;
}
function opened(j, status) {
  if (status === "Done")
    return { status, doneOn: date(), interviewed: hasInterview(j) };
  // They replied, so follow-ups are counted from zero again
  if (status === "Interview") return { status, follows: 0 };
  // The day it was saved becomes the day of applying
  if (status === "Applied" && j.status === "Saved")
    return { status, day: date() };
  return { status };
}
// What changes when a round is added. One still waiting for a date is filled in
export function addRound(j, round) {
  const rounds = roundsOf(j).filter(
    (r) =>
      hasInterview(j) || Object.keys(blank).some((k) => k !== "ivType" && r[k]),
  );
  const waiting =
    j.status !== "Done" &&
    rounds.find(
      (r) =>
        !r.ivDate &&
        !r.over &&
        (!r.ivName || !round.ivName || r.ivName === round.ivName),
    );
  const past = roundOver(round);
  const closed = ended(j.status);
  const typed = Object.fromEntries(Object.entries(round).filter(([, v]) => v));
  return {
    ...setRounds(
      waiting
        ? rounds.map((r) => (r === waiting ? { ...r, ...typed } : r))
        : [
            // The ones before it took place, whatever their date says
            ...rounds.map((r) => (closed && !past ? { ...r, over: true } : r)),
            { rid: String(Date.now()), ...round },
          ],
    ),
    // An older round added for the record doesn't reopen anything
    ...(!(past && (closed || j.status === "Offer")) && { status: "Interview" }),
    ...(!past && { follows: 0 }),
  };
}

// Everything with a date: interviews, closing dates, follow-ups and other next steps
export function eventsOf(jobs) {
  const today = date();
  return jobs
    .flatMap((j) => {
      const rounds = roundsOf(j);
      return [
        ...rounds.map((r, i) => {
          const done = j.status === "Done" || !!r.over;
          return (
            r.ivDate &&
            !(j.status === "Rejected" && r.ivDate >= today) &&
            !(done && r.ivDate > today) && {
              key: j.id + "-" + r.rid,
              kind: "Interview",
              title:
                r.ivName ||
                "Interview" + (rounds.length > 1 ? " round " + (i + 1) : ""),
              day: r.ivDate,
              time: r.ivTime || "",
              done,
              job: withRound({ ...j, rounds }, r),
            }
          );
        }),
        j.closing &&
          ["Saved", "Applied"].includes(j.status) && {
            key: j.id + "-closing",
            kind: "Closing",
            title: "Closing date",
            day: j.closing,
            time: "",
            done: j.status !== "Saved", // already applied, nothing left to do
            job: j,
          },
        j.next &&
          !isClosed(j) && {
            key: j.id + "-next",
            kind: isInterview(j) ? "Interview" : "Follow",
            title: j.action || "Follow up",
            day: j.next,
            time: "",
            late: !isInterview(j) && j.next < today,
            job: j,
          },
      ];
    })
    .filter(Boolean)
    .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
}

// Turns what was typed into a web address, or "" when it isn't one
export function webLink(text) {
  let s = (text || "").trim();
  if (!s || /\s/.test(s)) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = "https://" + s;
  try {
    const u = new URL(s);
    return /^https?:$/.test(u.protocol) && u.hostname.includes(".")
      ? u.href
      : "";
  } catch {
    return "";
  }
}

// These look at the round on top, so they need a job from current()
export const interviewOver = (j) =>
  j.status === "Done" ? hasInterview(j) : roundOver(j);
export const ahead = (j) =>
  j.status === "Interview" && !!j.ivDate && !roundOver(j);
// The day of the last interview that took place, "" when there was none.
// One marked as done early has no reliable date but that day
export function heldOn(j) {
  const last =
    j.status === "Done"
      ? hasInterview(j) && j
      : roundsOf(j).findLast(roundOver);
  if (!last) return "";
  return last.ivDate && last.ivDate <= date()
    ? last.ivDate
    : j.doneOn || date();
}
// It is over and nothing has been sent or planned since
export const needsThanks = (j) =>
  ["Interview", "Done"].includes(j.status) &&
  interviewOver(j) &&
  !j.next &&
  !(j.followed >= heldOn(j));

const days = (n) => n + (n === 1 ? " day" : " days");
export const followsOf = (j) => j.follows ?? (j.followed ? 1 : 0);
// Days without an answer since applying or since the last interview.
// due: a week of silence and no reminder set, so it is time to do something
export function noReply(j) {
  const since =
    j.status === "Applied"
      ? j.day
      : j.status === "Interview" && !ahead(j)
        ? heldOn(j)
        : "";
  const waited = since ? -daysAway(since) : 0;
  if (waited < 1) return null;
  const quiet = j.followed > since ? -daysAway(j.followed) : waited;
  const due = !j.next && quiet >= 7;
  return {
    days: waited,
    due,
    moveOn: due && (followsOf(j) > 1 || waited > 44),
    text: due ? days(waited) + ", no reply" : "Waiting " + days(waited),
    since:
      days(waited) +
      (j.status === "Applied" ? " since you applied" : " since the interview"),
  };
}

// Where, how and how much, and the closing date while there is still time to apply
export const jobLine = (j) =>
  [j.place, j.mode, j.salary?.replace(/(\D) (?=\d)/, "$1\u00a0")] // keeps "RM 3,500" on one line
    .filter(Boolean)
    .join(" · ");
export function Extra({ job }) {
  const n = job.status === "Saved" && job.closing && daysAway(job.closing);
  return (
    <>
      {typeof n === "number" && (
        <small className={n >= 0 && n < 4 ? "near" : ""}>
          {n < 0
            ? "Closed " + fmt(job.closing)
            : "Closes " + relative(job.closing).toLowerCase()}
        </small>
      )}
      {jobLine(job) && <small>{jobLine(job)}</small>}
    </>
  );
}

// long: used on interview cards, where there is no "Follow up" heading above it
export function Remind({ job, open, long }) {
  if (isClosed(job)) return long ? null : <span className="remind">–</span>;
  const day = job.next,
    late = day && day < date(),
    quiet = !long && noReply(job);
  const text = !day
    ? long
      ? "Set follow-up"
      : quiet?.due
        ? quiet.moveOn
          ? "Move on?"
          : "Follow up"
        : "Set"
    : late
      ? "Late · " + fmt(day)
      : day === date()
        ? "Today"
        : fmt(day);
  return (
    <button
      className={
        "remind" + (late ? " late" : day ? " set" : quiet?.due ? " due" : "")
      }
      aria-label={(day ? "Change" : "Set") + " follow-up for " + job.company}
      title={day ? job.action || "Follow up" : undefined}
      onClick={() => open(job)}
    >
      {day ? <Bell /> : <BellPlus />}
      {long && day ? "Follow up: " + text : text}
    </button>
  );
}

// How much this job is wanted. The same star again takes the rating away
export function Stars({ job, rate }) {
  return (
    <span
      className="stars"
      role="group"
      aria-label={"Rating" + (job.company ? " for " + job.company : "")}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          aria-label={n + (n === 1 ? " star" : " stars")}
          aria-pressed={job.stars === n}
          className={n <= (job.stars || 0) ? "on" : ""}
          onClick={() => rate(job, n === job.stars ? undefined : n)}
        >
          <Star />
        </button>
      ))}
    </span>
  );
}

// The box a dialog starts in. It has to be marked before the dialog opens
export const first = (box) => box?.setAttribute("autofocus", "");

export function StatusPick({ job, change }) {
  return (
    <span className={"badge pick " + job.status}>
      <select
        aria-label={"Status for " + job.company}
        value={job.status}
        onChange={(e) => change(job, e.target.value)}
      >
        {stages.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </span>
  );
}

export function Agenda({ items, pick, empty = "No events scheduled." }) {
  if (!items.length) return <p>{empty}</p>;
  return items.map((e) => (
    <button
      key={e.key}
      className={"event " + e.kind + "Event" + (e.late ? " late" : "")}
      onClick={() => pick(e)}
    >
      <span className="when">
        {fmt(e.day, { month: "short" })}
        <b>{Number(e.day.slice(-2))}</b>
      </span>
      <span>
        <b>
          {e.title} · {e.job.company}
        </b>
        <small>
          {e.late ? "Late · " : ""}
          {relative(e.day)}
          {e.time ? " · " + clock(e.time) : ""} · {e.job.role}
        </small>
      </span>
    </button>
  ));
}

export function Logo({ company }) {
  let icon = {
    Google: (
      <svg viewBox="0 0 24 24">
        <path
          fill="#4285f4"
          d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.2a5.4 5.4 0 0 1-2.3 3.5v3h3.8c2.2-2 3.3-5 3.3-8.7Z"
        />
        <path
          fill="#34a853"
          d="M12 23.5c3.1 0 5.7-1 7.7-2.5l-3.8-3c-3.5 2.2-8.8.9-10.4-3.8H1.6v3A11.5 11.5 0 0 0 12 23.5"
        />
        <path
          fill="#fbbc05"
          d="M5.5 14.2a7 7 0 0 1 0-4.4v-3H1.6a11.5 11.5 0 0 0 0 10.4Z"
        />
        <path
          fill="#ea4335"
          d="M5.5 9.8C7 5.4 12.4 3.6 16.2 7l3.5-3.4A11.5 11.5 0 0 0 1.6 6.8Z"
        />
      </svg>
    ),
    Spotify: (
      <svg viewBox="0 0 30 30">
        <circle cx="15" cy="15" r="15" fill="#1ed760" />
        {[10, 15, 20].map((y, i) => (
          <path
            key={y}
            d={`M${5 + i * 1.5} ${y} Q15 ${y - 3} ${25 - i * 1.5} ${y + 2}`}
            fill="none"
            stroke="#111"
            strokeWidth={3 - i * 0.5}
            strokeLinecap="round"
          />
        ))}
      </svg>
    ),
    Figma: (
      <svg viewBox="0 0 30 30">
        <path fill="#f24e1e" d="M15 0H10a5 5 0 0 0 0 10h5" />
        <path fill="#ff7262" d="M15 0h5a5 5 0 0 1 0 10h-5" />
        <path fill="#a259ff" d="M15 10H10a5 5 0 0 0 0 10h5" />
        <circle cx="20" cy="15" r="5" fill="#1abcfe" />
        <path fill="#0acf83" d="M15 20H10a5 5 0 1 0 5 5" />
      </svg>
    ),
    Notion: (
      <b
        style={{
          font: "bold 21px Georgia",
          border: "2px solid",
          padding: "0 3px",
          transform: "rotate(-6deg)",
          color: "black",
        }}
      >
        N
      </b>
    ),
    Airbnb: (
      <svg viewBox="0 0 30 30">
        <path
          d="M15 22C2 36 0 23 5 15L11 4Q15-2 19 4L26 18C31 30 21 30 15 22C2 6 28 6 15 22Z"
          fill="none"
          stroke="#ff5266"
          strokeWidth="2.4"
        />
      </svg>
    ),
  }[company];
  return (
    <span className="logo">
      {React.isValidElement(icon) ? icon : company[0]?.toUpperCase()}
    </span>
  );
}
