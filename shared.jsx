import React from "react";
import { Bell, BellPlus } from "lucide-react";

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
export const isInterview = (j) => /interview/i.test(j.action || "");

// Belongs on the Interviews page. A finished one without a date stays there too
export const hasInterview = (j) =>
  j.status === "Interview" ||
  !!j.ivDate ||
  (j.status === "Done" && !!j.interviewed);
// Nothing more to do, so its reminders stay quiet
export const isClosed = (j) =>
  j.status === "Rejected" || (j.status === "Done" && !hasInterview(j));
export const statusChange = (j, status) =>
  status === "Done" && j.status !== "Done"
    ? { status, doneOn: date(), interviewed: hasInterview(j) }
    : { status };

// Everything with a date: interviews, follow-ups and other next steps
export function eventsOf(jobs) {
  return jobs
    .flatMap((j) => [
      j.ivDate &&
        !(j.status === "Rejected" && j.ivDate >= date()) &&
        !(j.status === "Done" && j.ivDate > date()) && {
          key: j.id + "-interview",
          kind: "Interview",
          title: "Interview",
          day: j.ivDate,
          time: j.ivTime || "",
          done: j.status === "Done",
          job: j,
        },
      j.next &&
        !isClosed(j) && {
          key: j.id + "-next",
          kind: isInterview(j) ? "Interview" : "Follow",
          title: j.action || "Follow up",
          day: j.next,
          time: "",
          late: !isInterview(j) && j.next < date(),
          job: j,
        },
    ])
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

// Marked as done, or its start time has passed
export const interviewOver = (j) =>
  j.status === "Done"
    ? hasInterview(j)
    : !!j.ivDate &&
      new Date(j.ivDate + "T" + (j.ivTime || "23:59")) < new Date();
// The day it took place. One marked as done early has no reliable date but that day
export const heldOn = (j) =>
  j.ivDate && j.ivDate <= date() ? j.ivDate : j.doneOn || date();
// It is over and nothing has been sent or planned since
export const needsThanks = (j) =>
  ["Interview", "Done"].includes(j.status) &&
  interviewOver(j) &&
  !j.next &&
  !(j.followed >= heldOn(j));

// long: used on interview cards, where there is no "Follow up" heading above it
export function Remind({ job, open, long }) {
  if (isClosed(job)) return long ? null : <span className="remind">–</span>;
  const day = job.next,
    late = day && day < date();
  const text = !day
    ? long
      ? "Set follow-up"
      : "Set"
    : late
      ? "Late · " + fmt(day)
      : day === date()
        ? "Today"
        : fmt(day);
  return (
    <button
      className={"remind" + (late ? " late" : day ? " set" : "")}
      aria-label={(day ? "Change" : "Set") + " follow-up for " + job.company}
      title={day ? job.action || "Follow up" : undefined}
      onClick={() => open(job)}
    >
      {day ? <Bell /> : <BellPlus />}
      {long && day ? "Follow up: " + text : text}
    </button>
  );
}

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
