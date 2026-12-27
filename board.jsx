import React, { useState } from "react";
import { ChecklistButton } from "./checklist.jsx";
import {
  Extra,
  Logo,
  Remind,
  Stars,
  StatusPick,
  ahead,
  clock,
  date,
  fmt,
  isClosed,
  noReply,
  relative,
} from "./shared.jsx";

const columns = ["Saved", "Applied", "Interview", "Offer", "Done", "Rejected"];

// The one date that matters most at this stage
function when(j) {
  if (j.status === "Interview" && j.ivDate)
    return (
      "Interview " +
      relative(j.ivDate).toLowerCase() +
      (j.ivTime && ahead(j) ? ", " + clock(j.ivTime) : "")
    );
  if (j.status === "Interview") return "No interview date yet";
  return (
    (j.direct ? "Added " : j.status === "Saved" ? "Saved " : "Applied ") +
    fmt(j.day)
  );
}

// Next interviews and closing dates come first, the rest stays newest first
const turn = (j) =>
  ahead(j)
    ? j.ivDate + j.ivTime
    : j.status === "Saved" && j.closing >= date()
      ? j.closing
      : "9";

// loved: already sorted with the favourites on top, so keep that order.
// Drag a card to change its status. On phones the status menu does the same
export function Board({
  jobs,
  open,
  change,
  followUp,
  rate,
  checklist,
  loved,
}) {
  const [held, hold] = useState(null),
    [over, enter] = useState("");
  const release = () => {
    hold(null);
    enter("");
  };
  return (
    <div className="board">
      {columns.map((status) => {
        const list = jobs
          .filter((j) => j.status === status)
          .sort((a, b) => (loved ? 0 : turn(a).localeCompare(turn(b))));
        return (
          <section
            key={status}
            aria-label={status}
            className={
              "column" +
              (list.length ? "" : " empty") +
              (held && held.status !== status && over === status ? " over" : "")
            }
            onDragOver={(e) => {
              if (!held) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (over !== status) enter(status);
            }}
            onDrop={(e) => {
              if (!held) return;
              e.preventDefault();
              release();
              change(held, status);
            }}
          >
            <h2>
              <i className={status} />
              {status} <small>{list.length}</small>
            </h2>
            {list.map((j) => {
              const quiet = noReply(j);
              return (
                <article
                  key={j.id}
                  draggable
                  className={"card" + (held?.id === j.id ? " held" : "")}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", j.company);
                    hold(j);
                  }}
                  onDragEnd={release}
                >
                  <button className="name" onClick={() => open(j)}>
                    <Logo company={j.company} />
                    <span>
                      {j.company}
                      <small>{j.role}</small>
                    </span>
                  </button>
                  <span>
                    <Extra job={j} />
                    <small>{when(j)}</small>
                    {quiet && (
                      <small className={quiet.due ? "quiet" : ""}>
                        {quiet.text}
                      </small>
                    )}
                  </span>
                  <Stars job={j} rate={rate} />
                  <div className="foot">
                    <StatusPick job={j} change={change} />
                    {!isClosed(j) && <Remind job={j} open={followUp} />}
                    <ChecklistButton job={j} open={checklist} />
                  </div>
                </article>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
