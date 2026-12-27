import React, { useState } from "react";
import { ListChecks, Plus, X } from "lucide-react";
import { isClosed } from "./shared.jsx";

// Steps to pick from at each stage
const early = [
  "Read the job post",
  "Update resume",
  "Write cover letter",
  "Send application",
  "Research the company",
];
const ideas = {
  Saved: early,
  Applied: early,
  Interview: [
    "Research the company",
    "Practise common questions",
    "Prepare questions to ask",
    "Plan the trip or test the link",
    "Choose what to wear",
  ],
  Offer: [
    "Read the offer letter",
    "Ask about benefits",
    "Compare with other jobs",
    "Reply to the company",
  ],
};
const ticked = (todo) => todo.filter((t) => t.done).length;

export function ChecklistButton({ job, open }) {
  const todo = job.todo || [];
  if (!todo.length && isClosed(job)) return null;
  return (
    <button
      className={
        "steplist" +
        (todo.length ? (ticked(todo) === todo.length ? " all" : " set") : "")
      }
      aria-label={"Checklist for " + job.company}
      onClick={() => open(job)}
    >
      <ListChecks />
      {todo.length
        ? ticked(todo) + " of " + todo.length + " done"
        : "Checklist"}
    </button>
  );
}

// Every tick is saved at once, so there is nothing to forget.
// job is the saved one, also after a change from another device
export function Checklist({ job, save, close }) {
  const [text, type] = useState("");
  if (!job) return <p>This application was removed.</p>;
  const todo = job.todo || [];
  const left = (ideas[job.status] || []).filter(
    (s) => !todo.some((t) => t.text === s),
  );
  const set = (list) => save({ todo: list.length ? list : undefined });
  const add = (...steps) =>
    set([...todo, ...steps.map((s) => ({ text: s, done: false }))]);
  return (
    <div className="checklist">
      <p className="lead">
        <b>{job.company}</b> · {job.role}
      </p>
      {!!todo.length && (
        <>
          <div className="meter" aria-hidden="true">
            <i style={{ width: (100 * ticked(todo)) / todo.length + "%" }} />
          </div>
          <small role="status">
            {ticked(todo) === todo.length
              ? "All done. Well done!"
              : ticked(todo) + " of " + todo.length + " done"}
          </small>
          <ul>
            {todo.map((t, i) => (
              <li key={i}>
                <label>
                  <input
                    type="checkbox"
                    checked={t.done}
                    onChange={() =>
                      set(
                        todo.map((x, n) =>
                          n === i ? { ...x, done: !x.done } : x,
                        ),
                      )
                    }
                  />
                  <span>{t.text}</span>
                </label>
                <button
                  aria-label={"Remove " + t.text}
                  onClick={() => set(todo.filter((_, n) => n !== i))}
                >
                  <X />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <form
        className="addstep"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() && add(text.trim())) type("");
        }}
      >
        <input
          aria-label="New step"
          placeholder="Add a step"
          maxLength="120"
          value={text}
          onChange={(e) => type(e.target.value)}
        />
        <button>Add</button>
      </form>
      {!!left.length && (
        <div className="text">
          <h3>Ideas to add</h3>
          <div className="chips">
            {left.map((s) => (
              <button key={s} onClick={() => add(s)}>
                <Plus />
                {s}
              </button>
            ))}
            {left.length > 1 && (
              <button className="link" onClick={() => add(...left)}>
                Add all
              </button>
            )}
          </div>
        </div>
      )}
      <div className="actions">
        <button className="primary" onClick={close}>
          Close
        </button>
      </div>
    </div>
  );
}
