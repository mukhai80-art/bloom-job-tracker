import React, { useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Agenda, clock, date, fmt } from "./shared.jsx";

export function Calendar({ events, pick, add }) {
  const [month, move] = useState(0);
  const [selected, select] = useState("");
  const now = new Date(),
    today = date();
  const first = new Date(now.getFullYear(), now.getMonth() + month, 1);
  const name = date(0, first).slice(0, 7);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  const weeks = Math.ceil((first.getDay() + last.getDate()) / 7);
  const on = (d) => events.filter((e) => e.day === d);
  function go(to) {
    move(to);
    select("");
  }
  return (
    <div className="grid">
      <section className="calendar">
        <div className="heading">
          <h2>{fmt(name + "-01", { month: "long", year: "numeric" })}</h2>
          <div className="steps">
            <button aria-label="Previous month" onClick={() => go(month - 1)}>
              <ChevronLeft />
            </button>
            <button
              onClick={() => {
                move(0);
                select(today);
              }}
            >
              Today
            </button>
            <button aria-label="Next month" onClick={() => go(month + 1)}>
              <ChevronRight />
            </button>
          </div>
        </div>
        <div className="days">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <b key={d}>{d}</b>
          ))}
          {Array.from({ length: weeks * 7 }, (_, i) => {
            const d = date(i - first.getDay(), first),
              items = on(d);
            return (
              <div
                key={d}
                className={
                  "day" +
                  (d.startsWith(name) ? "" : " other") +
                  (selected === d ? " chosen" : "") +
                  (today === d ? " today" : "")
                }
              >
                <button
                  className="pickday"
                  aria-pressed={selected === d}
                  aria-label={
                    fmt(d, { weekday: "long", month: "long", day: "numeric" }) +
                    (items.length
                      ? ", " +
                        items.length +
                        (items.length > 1 ? " events" : " event")
                      : "")
                  }
                  onClick={() => select(selected === d ? "" : d)}
                >
                  <span>{Number(d.slice(-2))}</span>
                </button>
                {items.slice(0, items.length > 3 ? 2 : 3).map((e) => (
                  <button
                    key={e.key}
                    className={
                      "chip " + e.kind + "Chip" + (e.late ? " late" : "")
                    }
                    title={e.title + " · " + e.job.company}
                    onClick={() => pick(e)}
                  >
                    {e.time && clock(e.time).replace(":00", "") + " "}
                    {e.job.company}
                  </button>
                ))}
                {items.length > 3 && (
                  <button className="more" onClick={() => select(d)}>
                    +{items.length - 2} more
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <div className="legend">
          <span className="InterviewChip">Interview</span>
          <span className="FollowChip">Follow up</span>
          <span className="ClosingChip">Closing date</span>
          <span className="late">Late</span>
        </div>
      </section>
      <section>
        <div className="heading">
          <h2>
            {selected
              ? fmt(selected, {
                  weekday: "long",
                  month: "short",
                  day: "numeric",
                })
              : fmt(name + "-01", { month: "long" })}
          </h2>
          {selected && (
            <button className="link" onClick={() => select("")}>
              Whole month
            </button>
          )}
        </div>
        <Agenda
          items={
            selected
              ? on(selected)
              : events.filter((e) => e.day.startsWith(name))
          }
          pick={pick}
          empty={
            selected ? "Nothing on this day." : "Nothing scheduled this month."
          }
        />
        {selected && (
          <button className="link addday" onClick={() => add(selected)}>
            <Plus />
            Add application with a reminder here
          </button>
        )}
      </section>
    </div>
  );
}
