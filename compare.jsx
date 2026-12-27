import React, { useState } from "react";
import { X } from "lucide-react";
import { Logo, Stars, StatusPick, isClosed } from "./shared.jsx";

const MOST = 3;
const order = ["Offer", "Interview", "Applied", "Saved"];
const rows = [
  ["Salary", "salary"],
  ["Benefits", "benefits"],
  ["Location", "place"],
  ["Office or remote", "mode"],
  ["Travel time", "travel"],
  ["Notes", "notes"],
];

// Two or three jobs side by side. Starts with the offers, or else with the
// two jobs that are furthest along
export function Compare({ jobs, open, change, rate }) {
  const all = jobs
    .filter((j) => !isClosed(j) && j.status !== "Done")
    .sort(
      (a, b) =>
        order.indexOf(a.status) - order.indexOf(b.status) ||
        (b.stars || 0) - (a.stars || 0) ||
        b.day.localeCompare(a.day),
    );
  const [ids, choose] = useState(() => {
    const offers = all.filter((j) => j.status === "Offer").length;
    return all.slice(0, Math.min(MOST, Math.max(2, offers))).map((j) => j.id);
  });
  const list = ids.map((id) => jobs.find((j) => j.id === id)).filter(Boolean);
  const others = all.filter((j) => !list.includes(j));
  if (list.length + others.length < 2)
    return (
      <section>
        <h2>Compare jobs side by side</h2>
        <p>
          Add at least two jobs. Then you can put their salary, benefits,
          location and travel time next to each other.
        </p>
      </section>
    );
  const cell = { role: "cell" };
  return (
    <section className="compare">
      {!!others.length && list.length < MOST && (
        <select
          aria-label="Add a job to compare"
          value=""
          onChange={(e) =>
            choose([...list.map((j) => j.id), Number(e.target.value)])
          }
        >
          <option value="">Add a job to compare</option>
          {others.map((j) => (
            <option key={j.id} value={j.id}>
              {j.company} · {j.role} ({j.status})
            </option>
          ))}
        </select>
      )}
      {!!list.length && (
        <table role="table" style={{ "--n": list.length }}>
          <thead role="rowgroup">
            <tr role="row">
              <td role="cell" />
              {list.map((j) => (
                <th key={j.id} scope="col" role="columnheader">
                  <div>
                    <button className="name" onClick={() => open(j)}>
                      <Logo company={j.company} />
                      <span>
                        {j.company}
                        <small>{j.role}</small>
                      </span>
                    </button>
                    <button
                      aria-label={"Stop comparing " + j.company}
                      onClick={() => choose(ids.filter((id) => id !== j.id))}
                    >
                      <X />
                    </button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup">
            <tr role="row">
              <th scope="row" role="rowheader">
                How much you want it
              </th>
              {list.map((j) => (
                <td key={j.id} {...cell}>
                  <Stars job={j} rate={rate} />
                </td>
              ))}
            </tr>
            <tr role="row">
              <th scope="row" role="rowheader">
                Status
              </th>
              {list.map((j) => (
                <td key={j.id} {...cell}>
                  <StatusPick job={j} change={change} />
                </td>
              ))}
            </tr>
            {rows.map(([title, key]) => (
              <tr key={key} role="row">
                <th scope="row" role="rowheader">
                  {title}
                </th>
                {list.map((j) => (
                  <td key={j.id} {...cell}>
                    {j[key]?.trim() || (
                      <button
                        className="link"
                        aria-label={
                          "Add " + title.toLowerCase() + " for " + j.company
                        }
                        onClick={() => open({ ...j, focus: key })}
                      >
                        Add
                      </button>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
