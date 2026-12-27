import React, { useState } from "react";
import { Copy, Check } from "lucide-react";
import {
  clock,
  date,
  fmt,
  heldOn,
  interviewOver,
  relative,
} from "./shared.jsx";

const soon = [
  ["Tomorrow", 1],
  ["In 3 days", 3],
  ["In 1 week", 7],
  ["In 2 weeks", 14],
].map(([label, n]) => [label, () => date(n)]);
// Before an interview, reminders are counted from the interview itself
const after = (j) =>
  [
    ["Day after interview", 1],
    ["3 days after", 3],
    ["1 week after", 7],
  ].map(([label, n]) => [label, () => date(n, j.ivDate + "T12:00")]);
const ahead = (j) =>
  j.status === "Interview" && !!j.ivDate && !interviewOver(j);
function message(j, name) {
  const long = (d) => fmt(d, { month: "long", day: "numeric" });
  const hello = "Hello" + (j.ivWho ? " " + j.ivWho : "") + ",\n\n";
  const bye = "\n\nThank you,\n" + name;
  if (ahead(j))
    return (
      hello +
      `Thank you for inviting me to interview for the ${j.role} position at ${j.company}. I would like to confirm that I will be there on ${long(j.ivDate)}${j.ivTime ? " at " + clock(j.ivTime) : ""}. Please let me know if there is anything I should prepare.` +
      bye
    );
  if (interviewOver(j))
    return (
      hello +
      `Thank you for speaking with me on ${long(heldOn(j))} about the ${j.role} position at ${j.company}. I enjoyed learning more about the team and I'm still very interested. Is there any update on the next step?` +
      bye
    );
  if (j.direct)
    return (
      hello +
      `Thank you for contacting me about the ${j.role} position at ${j.company}. I'm very interested and would like to check if there is any update on the interview.` +
      bye
    );
  return (
    hello +
    `I applied for the ${j.role} position at ${j.company} on ${long(j.day)} and would like to check if there is any update. I'm still very interested and happy to share anything else you need.` +
    bye
  );
}

export function FollowUp({ job, name, save, done }) {
  const choices = ahead(job) ? after(job) : soon;
  const [day, setDay] = useState(
    job.next || (ahead(job) ? choices[0][1]() : date(7)),
  );
  const [action, setAction] = useState(job.action || "");
  const [text, setText] = useState(() => message(job, name));
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert("Copy did not work. Select the message and copy it.");
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save({ next: day, action: action.trim() });
      }}
    >
      <p className="lead">
        <b>{job.company}</b> · {job.role}
        <small>
          {job.direct
            ? "Added "
            : job.status === "Saved"
              ? "Saved "
              : "Applied "}
          {relative(job.day).toLowerCase()}
          {job.ivDate &&
            " · Interview " +
              relative(job.ivDate).toLowerCase() +
              (job.ivTime ? ", " + clock(job.ivTime) : "")}
          {job.followed &&
            " · Last followed up " + relative(job.followed).toLowerCase()}
        </small>
      </p>
      <div className="chips" role="group" aria-label="Remind me">
        {choices.map(([label, on]) => (
          <button
            type="button"
            key={label}
            className={day === on() ? "active" : ""}
            onClick={() => setDay(on())}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="pair">
        <label>
          Remind me on
          <input
            type="date"
            required
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
        <label>
          What to do
          <input
            placeholder="Follow up"
            maxLength="60"
            value={action}
            onChange={(e) => setAction(e.target.value)}
          />
        </label>
      </div>
      {job.status !== "Saved" && (
        <label>
          Message you can send
          <textarea
            rows="10"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="button" className="link" onClick={copy}>
            {copied ? <Check /> : <Copy />}
            {copied ? "Copied" : "Copy message"}
          </button>
        </label>
      )}
      <div className="actions">
        {job.next && (
          <button type="button" onClick={() => save({ next: "", action: "" })}>
            Remove
          </button>
        )}
        <button type="button" onClick={done}>
          Mark as done
        </button>
        <button className="primary">
          {job.next ? "Save" : "Set reminder"}
        </button>
      </div>
    </form>
  );
}
