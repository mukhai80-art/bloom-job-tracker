import React, { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  ExternalLink,
  FileText,
  Link2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  UserRound,
  Video,
  X,
} from "lucide-react";
import {
  Logo,
  Remind,
  StatusPick,
  clock,
  fmt,
  interviewOver,
  isInterview,
  needsThanks,
  relative,
  webLink,
} from "./shared.jsx";
import { MAX_FILE, fileSize, forgetFile, keepFile } from "./files.js";

const kinds = { "Video call": Video, "Phone call": Phone, "In person": MapPin };

function fileNote(file, files) {
  const state = files.state[file.id];
  if (state === "sending") return "Uploading…";
  if (state === "here")
    return files.signedIn ? "Only on this device" : fileSize(file.size);
  if (state === "away" && !files.signedIn) return "On another device";
  return fileSize(file.size);
}

function Card({ job, edit, change, followUp, files }) {
  const Kind = kinds[job.ivType] || MapPin;
  const join = /^https?:\/\//i.test(job.ivWhere || "") && webLink(job.ivWhere);
  const known = job.links?.length || job.files?.length || job.url;
  return (
    <section className="iv">
      <div className="heading">
        <strong>
          <Logo company={job.company} />
          <span>
            {job.company}
            <small>{job.role}</small>
          </span>
        </strong>
        <StatusPick job={job} change={change} />
      </div>
      <div className={"slot" + (job.ivDate ? "" : " none")}>
        <CalendarDays />
        {job.ivDate ? (
          <span>
            <b>
              {fmt(job.ivDate, {
                weekday: "short",
                month: "short",
                day: "numeric",
              })}
              {job.ivTime && " · " + clock(job.ivTime)}
            </b>
            <small>{relative(job.ivDate)}</small>
          </span>
        ) : (
          <button className="link" onClick={() => edit(job)}>
            Add the date and time
          </button>
        )}
        {join && (
          <a className="join" href={join} target="_blank" rel="noreferrer">
            Join
          </a>
        )}
      </div>
      {needsThanks(job) && (
        <button className="thanks" onClick={() => followUp(job)}>
          <Mail />
          <span>
            <b>How did it go?</b>
            <small>Send a thank-you message or set a reminder</small>
          </span>
        </button>
      )}
      {(job.ivType || (job.ivWhere && !join)) && (
        <div className="fact">
          <Kind />
          <span>
            {[job.ivType, !join && job.ivWhere].filter(Boolean).join(" · ")}
          </span>
        </div>
      )}
      {job.ivWho && (
        <div className="fact">
          <UserRound />
          <span>{job.ivWho}</span>
        </div>
      )}
      {job.about && (
        <div className="text">
          <h3>About the company</h3>
          <p>{job.about}</p>
        </div>
      )}
      {job.prep && (
        <div className="text">
          <h3>To prepare</h3>
          <p>{job.prep}</p>
        </div>
      )}
      {!!known && (
        <div className="text">
          <h3>Links and files</h3>
          <div className="chips">
            {job.url && (
              <a href={job.url} target="_blank" rel="noreferrer">
                <ExternalLink />
                Job posting
              </a>
            )}
            {(job.links || []).map((l, i) => (
              <a key={i} href={l.url} target="_blank" rel="noreferrer">
                <Link2 />
                {l.name}
              </a>
            ))}
            {(job.files || []).map((f) => (
              <button key={f.id} onClick={() => files.open(f)}>
                <FileText />
                <span>
                  {f.name}
                  <small>{fileNote(f, files)}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="foot">
        <button className="link" onClick={() => edit(job)}>
          <Pencil />
          {job.about || job.prep || known ? "Edit details" : "Add details"}
        </button>
        <Remind job={job} open={followUp} long />
        {job.followed && (
          <small>Followed up {relative(job.followed).toLowerCase()}</small>
        )}
      </div>
    </section>
  );
}

export function Interviews({ jobs, edit, change, followUp, files }) {
  const at = (j) => (j.ivDate || "") + (j.ivTime || "");
  const all = jobs.filter(onPage).sort((a, b) => at(a).localeCompare(at(b)));
  const over = (j) => interviewOver(j) || j.status === "Rejected";
  const groups = [
    [
      "Coming up",
      [
        ...all.filter((j) => j.ivDate && !over(j)),
        ...all.filter((j) => !j.ivDate && !over(j)),
      ],
    ],
    ["Past", all.filter(over).reverse()],
  ];
  if (!all.length)
    return (
      <section>
        <h2>No interviews yet</h2>
        <p>
          Choose Add interview when a company wants to meet you, or change an
          application’s status to Interview. Its date, link, notes and files are
          kept here.
        </p>
      </section>
    );
  return groups.map(
    ([title, list]) =>
      !!list.length && (
        <div key={title} className="group">
          <h2>
            {title} <small>{list.length}</small>
          </h2>
          <div className="ivs">
            {list.map((j) => (
              <Card
                key={j.id}
                job={j}
                edit={edit}
                change={change}
                followUp={followUp}
                files={files}
              />
            ))}
          </div>
        </div>
      ),
  );
}

// Choose an earlier application, or type a company that isn't on the list
function Target({ choices, hidden }) {
  const [fresh, setFresh] = useState(!choices.length);
  return (
    <>
      {!!choices.length && (
        <div className="chips" role="group" aria-label="Interview for">
          {["From my applications", "Another company"].map((label, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={fresh === !!i}
              className={fresh === !!i ? "active" : ""}
              onClick={() => setFresh(!!i)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {fresh ? (
        <div className="pair">
          <label>
            Company
            <input name="company" required pattern=".*\S.*" maxLength="120" />
          </label>
          <label>
            Position
            <input name="role" required pattern=".*\S.*" maxLength="120" />
          </label>
        </div>
      ) : (
        <label>
          Application
          <select name="target" required defaultValue="">
            <option value="" disabled>
              Choose an application
            </option>
            {choices.map((j) => (
              <option key={j.id} value={j.id}>
                {j.company} · {j.role} ({j.status})
              </option>
            ))}
          </select>
          {hidden && (
            <small>
              Companies already on this page aren’t listed. Use Edit details on
              their card.
            </small>
          )}
        </label>
      )}
    </>
  );
}

const onPage = (j) => j.status === "Interview" || !!j.ivDate;
export function InterviewForm({ job, jobs, save, close, files }) {
  const [links, setLinks] = useState(
    job.links?.length ? job.links : [{ name: "", url: "" }],
  );
  const [kept, setKept] = useState(job.files || []);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const fresh = useRef([]),
    saved = useRef(false);
  // Files picked but never saved are not left behind in the browser
  useEffect(
    () => () => {
      if (!saved.current) fresh.current.forEach(forgetFile);
    },
    [],
  );
  const setLink = (i, change) =>
    setLinks(links.map((l, n) => (n === i ? { ...l, ...change } : l)));
  async function attach(input) {
    const picked = [...input.files];
    input.value = "";
    const bad = picked.find((f) => f.size > MAX_FILE || !f.size);
    setError(
      !bad
        ? ""
        : bad.size
          ? bad.name + " is over 5 MB. Add a link to it instead."
          : bad.name + " is empty.",
    );
    setAdding(true);
    try {
      for (const f of picked) {
        if (f === bad || f.size > MAX_FILE || !f.size) continue;
        const item = await keepFile(f);
        fresh.current.push(item.id);
        setKept((k) => [...k, item]);
      }
    } catch {
      setError(
        "That file could not be saved. Your browser storage may be full.",
      );
    }
    setAdding(false);
  }
  function submit(e) {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    const filled = links.filter((l) => l.url.trim() || l.name.trim());
    const wrong = filled.find((l) => !webLink(l.url));
    if (wrong)
      return setError(
        "Check this link: " + (wrong.url || wrong.name + " has no address"),
      );
    const where = v.ivWhere.trim();
    const details = {
      ivDate: v.ivDate,
      ivTime: v.ivTime,
      ivType: v.ivType,
      ivWhere:
        v.ivType !== "In person" && /^[\w-]+(\.[\w-]+)+\//.test(where)
          ? webLink(where) || where
          : where,
      ivWho: v.ivWho.trim(),
      about: v.about.trim(),
      prep: v.prep.trim(),
      links: filled.map((l) => {
        const url = webLink(l.url);
        return { name: l.name.trim() || new URL(url).hostname, url };
      }),
      files: kept,
      // an older "Interview" calendar entry becomes this date
      ...(isInterview(job) && { next: "", action: "" }),
    };
    const target = v.target
      ? { id: Number(v.target) }
      : { company: v.company?.trim(), role: v.role?.trim() };
    if (!save(details, target)) return;
    saved.current = true;
    const ids = kept.map((f) => f.id);
    fresh.current.filter((id) => !ids.includes(id)).forEach(forgetFile);
    files.remove((job.files || []).filter((f) => !ids.includes(f.id)));
  }
  return (
    <form onSubmit={submit}>
      {jobs ? (
        <Target
          choices={jobs
            .filter((j) => !onPage(j))
            .sort((a, b) => b.day.localeCompare(a.day))}
          hidden={jobs.some(onPage)}
        />
      ) : (
        <p className="lead">
          <b>{job.company}</b> · {job.role}
        </p>
      )}
      <div className="pair">
        <label>
          Date
          <input
            type="date"
            name="ivDate"
            defaultValue={job.ivDate || (isInterview(job) ? job.next : "")}
          />
        </label>
        <label>
          Time
          <input type="time" name="ivTime" defaultValue={job.ivTime} />
        </label>
      </div>
      <div className="pair">
        <label>
          How
          <select name="ivType" defaultValue={job.ivType || "Video call"}>
            {Object.keys(kinds).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Who you will meet
          <input name="ivWho" maxLength="120" defaultValue={job.ivWho} />
        </label>
      </div>
      <label>
        Meeting link or address
        <input
          name="ivWhere"
          maxLength="500"
          placeholder="https://meet.google.com/… or office address"
          defaultValue={job.ivWhere}
        />
      </label>
      <label>
        About the company
        <textarea
          name="about"
          rows="3"
          placeholder="What they do, size, why you like them"
          defaultValue={job.about}
        />
      </label>
      <label>
        To prepare
        <textarea
          name="prep"
          rows="3"
          placeholder="Questions to ask, things to bring or practise"
          defaultValue={job.prep}
        />
      </label>
      <fieldset>
        <legend>Links to know</legend>
        {links.map((l, i) => (
          <div className="linkrow" key={i}>
            <input
              aria-label="Link name"
              placeholder="Name"
              maxLength="60"
              value={l.name}
              onChange={(e) => setLink(i, { name: e.target.value })}
            />
            <input
              aria-label="Link address"
              placeholder="company.com"
              inputMode="url"
              value={l.url}
              onChange={(e) => setLink(i, { url: e.target.value })}
            />
            <button
              type="button"
              aria-label="Remove link"
              onClick={() => setLinks(links.filter((_, n) => n !== i))}
            >
              <X />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="link"
          onClick={() => setLinks([...links, { name: "", url: "" }])}
        >
          <Plus />
          Add link
        </button>
      </fieldset>
      <fieldset>
        <legend>Files to know</legend>
        {kept.map((f) => (
          <div className="linkrow file" key={f.id}>
            <FileText />
            <span>
              {f.name}
              <small>{fileSize(f.size)}</small>
            </span>
            <button
              type="button"
              aria-label={"Remove " + f.name}
              onClick={() => setKept(kept.filter((k) => k.id !== f.id))}
            >
              <X />
            </button>
          </div>
        ))}
        <label className="link upload">
          <Plus />
          {adding ? "Adding…" : "Add file"}
          <input
            type="file"
            multiple
            aria-label="Add file"
            disabled={adding}
            onChange={(e) => attach(e.target)}
          />
        </label>
        <small>Resume, job description or portfolio, up to 5 MB each.</small>
      </fieldset>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button className="primary" disabled={adding}>
          {jobs ? "Add interview" : "Save details"}
        </button>
      </div>
    </form>
  );
}
