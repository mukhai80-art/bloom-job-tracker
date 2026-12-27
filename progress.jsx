import React from "react";
import { reached } from "./shared.jsx";

const many = (n, one) => n + " " + one + (n === 1 ? "" : "s");

// How far the applications that were sent got. sent: only those, not saved jobs
export function Progress({ sent, direct }) {
  const interviews = sent.filter((j) => reached(j) > 0).length,
    offers = sent.filter((j) => reached(j) > 1).length,
    waiting = sent.filter((j) => j.status === "Applied").length,
    rejected = sent.filter((j) => j.status === "Rejected").length;
  if (!sent.length)
    return (
      <section>
        <h2>Nothing to show yet</h2>
        <p>
          Once you have applied for a job, you can see here how many
          applications become interviews and offers.
        </p>
      </section>
    );
  const rows = [
    ["Applied", sent.length, many(sent.length, "application") + " sent"],
    [
      "Interview",
      interviews,
      share(interviews, sent.length) + " of your applications got an interview",
    ],
    [
      "Offer",
      offers,
      interviews
        ? share(offers, interviews) + " of your interviews became an offer"
        : "Offers come after interviews",
    ],
  ];
  return (
    <section className="funnel">
      <h2>From application to offer</h2>
      <dl>
        {rows.map(([title, n, text]) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd>
              <span className="track">
                <i style={{ width: (100 * n) / sent.length + "%" }} />
              </span>
              <b>{n}</b>
              <small>{text}</small>
            </dd>
          </div>
        ))}
      </dl>
      <p>
        {waiting
          ? many(waiting, "application") + " still waiting for an answer"
          : "No applications waiting for an answer"}
        {rejected ? ", " + rejected + " not selected" : ""}.
        {!!direct &&
          " Not counted: " +
            many(direct, "interview") +
            " you got without applying."}
      </p>
      {sent.length < 5 && (
        <p>
          With only a few applications these numbers can change quickly. They
          tell you more as you add more.
        </p>
      )}
    </section>
  );
}
const share = (n, of) => Math.round((100 * n) / of) + "%";
