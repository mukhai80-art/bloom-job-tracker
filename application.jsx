import React, { useState } from "react";
import { ChevronDown, FileText, Plus, Trash2, X } from "lucide-react";
import { Stars, date, first, stages } from "./shared.jsx";
import { fileProblem, fileSize, useFresh } from "./files.js";

const has = (job, keys) => keys.some((k) => job[k]);
const details = [
  "closing",
  "salary",
  "place",
  "mode",
  "benefits",
  "travel",
  "cv",
];

// A part of the form that stays closed until it is needed
function Fold({ title, hint, open, children }) {
  const [start] = useState(open);
  return (
    <details open={start}>
      <summary>
        <span>
          {title}
          <small>{hint}</small>
        </span>
        <ChevronDown />
      </summary>
      <div className="fold">{children}</div>
    </details>
  );
}

// The resume sent for this job: one used before, or a new file
function Resume({ cv, set, earlier, files, fresh, busy, setBusy }) {
  const [error, setError] = useState("");
  async function pick(input) {
    const [file] = input.files;
    input.value = "";
    if (!file) return;
    const problem = fileProblem(file);
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      set(await fresh.add(file));
    } catch {
      setError(
        "That file could not be saved. Your browser storage may be full.",
      );
    }
    setBusy(false);
  }
  return (
    <fieldset>
      <legend>Resume you sent</legend>
      {cv ? (
        <div className="linkrow file">
          <FileText />
          <span>
            <button
              type="button"
              className="link"
              onClick={() => files.open(cv)}
            >
              {cv.name}
            </button>
            <small>{fileSize(cv.size)}</small>
          </span>
          <button
            type="button"
            aria-label={"Remove " + cv.name}
            onClick={() => set(null)}
          >
            <X />
          </button>
        </div>
      ) : (
        <>
          {!!earlier.length && (
            <select
              aria-label="Resume you used before"
              value=""
              onChange={(e) =>
                set(earlier.find((f) => f.id === e.target.value))
              }
            >
              <option value="">Choose one you used before</option>
              {earlier.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({fileSize(f.size)})
                </option>
              ))}
            </select>
          )}
          <label className="link upload">
            <Plus />
            {busy ? "Adding…" : "Add resume"}
            <input
              type="file"
              aria-label="Add resume"
              disabled={busy}
              onChange={(e) => pick(e.target)}
            />
          </label>
          <small>PDF or Word, up to 5 MB.</small>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function ApplicationForm({ job, jobs, files, save, remove, close }) {
  const today = date();
  const [cv, setCv] = useState(job.cv || null);
  const [stars, rate] = useState(job.stars);
  const [busy, setBusy] = useState(false);
  const start = (key) => (job.focus === key ? first : undefined);
  const fresh = useFresh();
  const earlier = [
    ...new Map(jobs.filter((j) => j.cv).map((j) => [j.cv.id, j.cv])).values(),
  ];
  function submit(e) {
    e.preventDefault();
    const { notes, ...rest } = Object.fromEntries(new FormData(e.target));
    const typed = Object.fromEntries(
      Object.entries(rest).map(([k, v]) => [k, v.trim()]),
    );
    // Boxes left empty take no space in the saved record
    for (const k of [
      "closing",
      "salary",
      "place",
      "mode",
      "benefits",
      "travel",
      "cName",
      "cEmail",
      "cPhone",
    ])
      typed[k] ||= undefined;
    if (
      save({ ...typed, notes, stars, cv: cv || undefined, sample: undefined })
    )
      fresh.keep(cv ? [cv] : []);
  }
  return (
    <form
      onSubmit={submit}
      onInvalidCapture={(e) => {
        // a closed part can't show what is wrong in it
        const part = e.target.closest("details");
        if (part) part.open = true;
      }}
    >
      <label>
        Company
        <input
          name="company"
          pattern=".*\S.*"
          required
          defaultValue={job.company}
        />
      </label>
      <label>
        Position
        <input name="role" required pattern=".*\S.*" defaultValue={job.role} />
      </label>
      <div className="wish">
        How much do you want it?
        <Stars job={{ stars }} rate={(_, n) => rate(n)} />
      </div>
      <div className="pair">
        <label>
          Status
          <select
            name="status"
            defaultValue={job.status}
            onChange={(e) => {
              // the day it was saved becomes the day of applying
              const { day } = e.target.form.elements;
              if (
                job.id &&
                job.status === "Saved" &&
                e.target.value === "Applied" &&
                day.value === job.day
              )
                day.value = today;
            }}
          >
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Applied / saved date
          <input
            name="day"
            required
            type="date"
            max={today}
            defaultValue={job.day}
          />
        </label>
      </div>
      <label>
        Job link
        <input
          name="url"
          type="url"
          pattern="https?://.+"
          placeholder="https://"
          defaultValue={job.url}
        />
      </label>
      <Fold
        title="Job details"
        hint="Closing date, salary, benefits, location, resume"
        open={details.includes(job.focus) || has(job, details)}
      >
        <div className="pair">
          <label>
            Closing date
            <input name="closing" type="date" defaultValue={job.closing} />
          </label>
          <label>
            Salary
            <input
              name="salary"
              ref={start("salary")}
              maxLength="60"
              placeholder="RM 3,500 – 4,500"
              defaultValue={job.salary}
            />
          </label>
        </div>
        <div className="pair">
          <label>
            Location
            <input
              name="place"
              ref={start("place")}
              maxLength="80"
              placeholder="Kuala Lumpur"
              defaultValue={job.place}
            />
          </label>
          <label>
            Office or remote
            <select name="mode" ref={start("mode")} defaultValue={job.mode}>
              <option value="">Not sure yet</option>
              {["Office", "Hybrid", "Remote"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Benefits
          <textarea
            name="benefits"
            ref={start("benefits")}
            rows="2"
            maxLength="600"
            placeholder="Medical, leave, bonus"
            defaultValue={job.benefits}
          />
        </label>
        <label>
          Travel time
          <input
            name="travel"
            ref={start("travel")}
            maxLength="60"
            placeholder="30 minutes by car"
            defaultValue={job.travel}
          />
        </label>
        <Resume
          cv={cv}
          set={setCv}
          earlier={earlier}
          files={files}
          fresh={fresh}
          busy={busy}
          setBusy={setBusy}
        />
      </Fold>
      <Fold
        title="Contact person"
        hint="Recruiter’s name, email and phone"
        open={
          job.focus === "contact" || has(job, ["cName", "cEmail", "cPhone"])
        }
      >
        <label>
          Name
          <input
            name="cName"
            autoFocus={job.focus === "contact"}
            maxLength="80"
            autoComplete="off"
            defaultValue={job.cName}
          />
        </label>
        <label>
          Email
          <input
            name="cEmail"
            type="email"
            maxLength="120"
            autoComplete="off"
            placeholder="name@company.com"
            defaultValue={job.cEmail}
          />
        </label>
        <label>
          Phone or WhatsApp
          <input
            name="cPhone"
            type="tel"
            maxLength="30"
            autoComplete="off"
            placeholder="012-345 6789"
            defaultValue={job.cPhone}
          />
          <small>Outside Malaysia, start with + and the country code.</small>
        </label>
      </Fold>
      <div className="pair">
        <label>
          Remind me to
          <input
            name="action"
            maxLength="60"
            placeholder="Follow up"
            defaultValue={job.action}
          />
        </label>
        <label>
          On
          <input name="next" type="date" defaultValue={job.next} />
        </label>
      </div>
      {!job.id && job.next === date(7) && (
        <small>
          Set to one week from now. Clear the date if you don’t want a reminder.
        </small>
      )}
      <label>
        Notes
        <textarea name="notes" ref={start("notes")} defaultValue={job.notes} />
      </label>
      {job.url && (
        <a href={job.url} target="_blank" rel="noreferrer">
          Open job posting
        </a>
      )}
      <div className="actions">
        {job.id && (
          <button type="button" aria-label="Delete" onClick={remove}>
            <Trash2 />
          </button>
        )}
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button className="primary" disabled={busy}>
          {job.id ? "Save changes" : "Add application"}
        </button>
      </div>
    </form>
  );
}
