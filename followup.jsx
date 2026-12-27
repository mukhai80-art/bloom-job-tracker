import React, { useState } from "react";
import { Check, Copy, Hourglass, Mail, MessageCircle } from "lucide-react";
import {
  ahead,
  clock,
  date,
  fmt,
  followsOf,
  heldOn,
  noReply,
  relative,
} from "./shared.jsx";
import { chatLink, mailLink, onPhone } from "./contact.js";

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

const long = (d) => fmt(d, { month: "long", day: "numeric" });
// "Sarah Lim, Design Lead" is greeted as Sarah Lim
const person = (j) =>
  (j.cName || j.ivWho || "").split(/[,(/]| [-–] /)[0].trim();
function message(j, name) {
  const job = `the ${j.role} position at ${j.company}`,
    held = heldOn(j);
  let text = `I applied for ${job} on ${long(j.day)} and would like to check if there is any update. I'm still very interested and happy to share anything else you need.`;
  if (ahead(j))
    text = `Thank you for inviting me to interview for ${job}. I would like to confirm that I will be there on ${long(j.ivDate)}${j.ivTime ? " at " + clock(j.ivTime) : ""}. Please let me know if there is anything I should prepare.`;
  else if (held && j.followed >= held)
    text = `Thank you again for the interview on ${long(held)} for ${job}. I would like to check if there is any update on the next step. I'm still very interested and happy to share anything else you need.`;
  else if (held)
    text = `Thank you for the interview on ${long(held)} for ${job}. I enjoyed learning more about the team and I'm still very interested. Is there any update on the next step?`;
  else if (j.direct)
    text = `Thank you for contacting me about ${job}. I'm very interested and would like to check if there is any update on the interview.`;
  else if (j.followed && j.status === "Applied")
    text = `I applied for ${job} on ${long(j.day)} and wrote to you on ${long(j.followed)}. I would like to check again if there is any update. I'm still very interested and happy to share anything else you need.`;
  return `Hello${person(j) && " " + person(j)},\n\n${text}\n\nThank you,\n${name}`;
}
function subject(j) {
  if (ahead(j)) return `Interview for ${j.role} on ${long(j.ivDate)}`;
  if (heldOn(j)) return `Thank you for the interview – ${j.role}`;
  return j.direct
    ? `${j.role} position at ${j.company}`
    : `My application for ${j.role}`;
}

export function FollowUp({ job, name, save, done, moveOn, addContact }) {
  const choices = ahead(job) ? after(job) : soon;
  const [day, setDay] = useState(
    job.next || (ahead(job) ? choices[0][1]() : date(7)),
  );
  const [action, setAction] = useState(job.action || "");
  const [text, setText] = useState(() => message(job, name));
  const [copied, setCopied] = useState(false);
  const [opened, setOpened] = useState(false);
  const quiet = noReply(job),
    times = followsOf(job);
  const contact = [job.cName, job.cEmail, job.cPhone].filter(Boolean);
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
      {quiet?.due && (
        <div className="tip">
          <Hourglass />
          <span>
            <b>{quiet.text}</b>
            <small>
              {quiet.moveOn
                ? (times
                    ? `You followed up ${times > 1 ? times + " times" : "once"}. `
                    : "") + "Try once more, or move on to other jobs."
                : "Send the message below, or move on to other jobs."}
            </small>
          </span>
          <button type="button" onClick={moveOn}>
            Move on
          </button>
        </div>
      )}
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
        <>
          <label>
            Message you can send
            <textarea
              className="grow"
              rows="10"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <div className="send">
            <a
              href={mailLink(job.cEmail, subject(job), text)}
              target={onPhone() ? undefined : "_blank"}
              rel="noreferrer"
              onClick={() => setOpened(true)}
            >
              <Mail />
              Email
            </a>
            <a
              href={chatLink(job.cPhone, text)}
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpened(true)}
            >
              <MessageCircle />
              WhatsApp
            </a>
            <button type="button" onClick={copy}>
              {copied ? <Check /> : <Copy />}
              {copied ? "Copied" : "Copy message"}
            </button>
            <small role="status">
              {opened ? (
                "Once you have sent it, choose Mark as done."
              ) : contact.length ? (
                "To " + contact.join(" · ")
              ) : (
                <>
                  You choose who gets it.{" "}
                  <button type="button" className="link" onClick={addContact}>
                    Save a contact person
                  </button>
                </>
              )}
            </small>
          </div>
        </>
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
