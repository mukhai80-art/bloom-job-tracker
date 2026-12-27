import React, { useState } from "react";
import {
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Circle,
  ExternalLink,
  Eye,
  FileText,
  Hourglass,
  Link2,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Star,
  Trash2,
  UserRound,
  Video,
  X,
} from "lucide-react";
import {
  Logo,
  Remind,
  StatusPick,
  clock,
  date,
  first,
  fmt,
  hasInterview,
  interviewOver,
  isClosed,
  isInterview,
  jobLine,
  needsThanks,
  noReply,
  relative,
  roundTitle,
  roundsOf,
  webLink,
  withRound,
} from "./shared.jsx";
import { chatLink, mailLink, onPhone, whatsapp } from "./contact.js";
import { ChecklistButton } from "./checklist.jsx";
import { fileProblem, fileSize, useFresh } from "./files.js";

const kinds = { "Video call": Video, "Phone call": Phone, "In person": MapPin };

function fileNote(file, files) {
  const state = files.state[file.id];
  if (state === "sending") return "Uploading…";
  if (state === "here")
    return files.signedIn ? "Only on this device" : fileSize(file.size);
  if (state === "away" && !files.signedIn) return "On another device";
  return fileSize(file.size);
}

const joinLink = (job) =>
  /^https?:\/\//i.test(job.ivWhere || "") && webLink(job.ivWhere);
const known = (job) =>
  job.links?.length || job.files?.length || job.url || job.cv;
const detailed = (job) =>
  !!(job.ivWho || job.ivWhere || job.about || job.prep || known(job));

const Who = ({ job }) => (
  <strong>
    <Logo company={job.company} />
    <span>
      {job.company}
      <small>{job.role}</small>
    </span>
  </strong>
);

// Without edit it only shows the date
function Slot({ job, edit }) {
  const join = !(job.ivDate && job.ivDate < date()) && joinLink(job),
    title = roundTitle(job);
  return (
    <div
      className={
        "slot" + (!job.ivDate ? " none" : interviewOver(job) ? " past" : "")
      }
    >
      <CalendarDays />
      <span>
        {title && <small className="nth">{title}</small>}
        {job.ivDate ? (
          <>
            <b>
              {fmt(job.ivDate, {
                weekday: "short",
                month: "short",
                day: "numeric",
              })}
              {job.ivTime && " · " + clock(job.ivTime)}
            </b>
            <small>{relative(job.ivDate)}</small>
          </>
        ) : !edit ? (
          "No date yet"
        ) : (
          <button className="link" onClick={() => edit(job)}>
            Add the date and time
          </button>
        )}
      </span>
      {join && (
        <a className="join" href={join} target="_blank" rel="noreferrer">
          Join
        </a>
      )}
    </div>
  );
}

const Text = ({ title, children }) => (
  <div className="text">
    <h3>{title}</h3>
    <p>{children}</p>
  </div>
);

// full: every line in full, for the read-only view
function Facts({ job, full, edit }) {
  const Kind = kinds[job.ivType] || MapPin,
    join = joinLink(job);
  return (
    <div className={"facts" + (full ? " full" : "")}>
      {(job.ivType || (job.ivWhere && (full || !join))) && (
        <div className="fact">
          <Kind />
          <span>
            {[job.ivType, !join && job.ivWhere].filter(Boolean).join(" · ")}
            {full && join && (
              <a href={join} target="_blank" rel="noreferrer">
                {job.ivWhere}
              </a>
            )}
          </span>
        </div>
      )}
      {job.ivWho && (
        <div className="fact">
          <UserRound />
          <span>{job.ivWho}</span>
        </div>
      )}
      {job.prep && <Text title="To prepare">{job.prep}</Text>}
      {job.went ? (
        <Text title="How it went">{job.went}</Text>
      ) : (
        edit &&
        interviewOver(job) && (
          <button
            className="link"
            onClick={() => edit({ ...job, focus: "went" })}
          >
            <Pencil />
            Write how it went
          </button>
        )
      )}
    </div>
  );
}

// The same for every round
function Company({ job, files, full }) {
  return (
    <div className={"facts" + (full ? " full" : "")}>
      {full && jobLine(job) && (
        <div className="fact">
          <BriefcaseBusiness />
          <span>{jobLine(job)}</span>
        </div>
      )}
      {full && job.travel && <Text title="Travel time">{job.travel}</Text>}
      {full && job.benefits && <Text title="Benefits">{job.benefits}</Text>}
      {job.about && <Text title="About the company">{job.about}</Text>}
      {!!known(job) && (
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
            {[...(job.cv ? [job.cv] : []), ...(job.files || [])].map((f, i) => (
              <button key={i} onClick={() => files.open(f)}>
                <FileText />
                <span>
                  {f.name}
                  <small>
                    {f === job.cv && "Resume you sent · "}
                    {fileNote(f, files)}
                  </small>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Contact({ job }) {
  if (!job.cName && !job.cEmail && !job.cPhone) return null;
  return (
    <div className="text">
      <h3>Contact person</h3>
      {job.cName && <p>{job.cName}</p>}
      <div className="chips">
        {job.cEmail && (
          <a
            href={mailLink(job.cEmail)}
            target={onPhone() ? undefined : "_blank"}
            rel="noreferrer"
          >
            <Mail />
            {job.cEmail}
          </a>
        )}
        {job.cPhone && (
          <a href={"tel:" + job.cPhone.replace(/[^\d+]/g, "")}>
            <Phone />
            {job.cPhone}
          </a>
        )}
        {whatsapp(job.cPhone) && (
          <a href={chatLink(job.cPhone)} target="_blank" rel="noreferrer">
            <MessageCircle />
            WhatsApp
          </a>
        )}
      </div>
    </div>
  );
}

function Planned({ job }) {
  const planned = job.next && !isClosed(job);
  if (!planned && !job.followed) return null;
  return (
    <div className="text">
      <h3>Follow up</h3>
      {planned && (
        <p>
          {(job.action || "Follow up") + " · " + fmt(job.next)} (
          {relative(job.next).toLowerCase()})
        </p>
      )}
      {job.followed && (
        <p>Last followed up {relative(job.followed).toLowerCase()}</p>
      )}
    </div>
  );
}

// An application to read. Everything is changed with Edit, so nothing changes by accident
export function ApplicationView({
  job,
  files,
  edit,
  interview,
  checklist,
  close,
}) {
  if (!job) return <p>This application was removed.</p>;
  const todo = job.todo || [];
  return (
    <div className="iv view">
      <div className="heading">
        <Who job={job} />
        <span className={"badge " + job.status}>{job.status}</span>
      </div>
      {job.stars && (
        <span
          className="stars"
          role="img"
          aria-label={job.stars + " of 5 stars"}
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <Star key={n} className={n <= job.stars ? "on" : ""} />
          ))}
        </span>
      )}
      <div className="fact">
        <CalendarDays />
        <span>
          {(job.direct
            ? "Added "
            : job.status === "Saved"
              ? "Saved "
              : "Applied ") + fmt(job.day)}
          {job.closing && " · Closing date " + fmt(job.closing)}
        </span>
      </div>
      <Company job={job} files={files} full />
      {hasInterview(job) && (
        <div className="round">
          <Slot job={job} />
          <button className="link" onClick={() => interview(job)}>
            <Eye />
            View interview
          </button>
        </div>
      )}
      <Contact job={job} />
      {!!todo.length && (
        <div className="text">
          <h3>Checklist</h3>
          <ul className="steps-read">
            {todo.map((t, i) => (
              <li key={i} className={t.done ? "done" : ""}>
                {t.done ? <CheckCircle2 aria-label="Done" /> : <Circle />}
                {t.text}
              </li>
            ))}
          </ul>
          <button className="link" onClick={() => checklist(job)}>
            Open checklist
          </button>
        </div>
      )}
      {job.notes?.trim() && <Text title="Notes">{job.notes}</Text>}
      <Planned job={job} />
      <div className="actions">
        <button onClick={() => edit(job)}>
          <Pencil />
          Edit
        </button>
        <button className="primary" onClick={close}>
          Close
        </button>
      </div>
    </div>
  );
}

export function InterviewView({ job, files, edit, close }) {
  const others = roundsOf(job)
    .filter((r) => r.rid !== job.rid)
    .map((r) => withRound(job, r));
  return (
    <div className="iv view">
      <div className="heading">
        <Who job={job} />
        <span className={"badge " + job.status}>{job.status}</span>
      </div>
      <Slot job={job} />
      <Facts job={job} full />
      {others.map((r) => (
        <div className="round" key={r.rid}>
          <Slot job={r} />
          <Facts job={r} full />
          <button
            className="link"
            aria-label={"Edit " + roundTitle(r)}
            onClick={() => edit(r)}
          >
            <Pencil />
            Edit this round
          </button>
        </div>
      ))}
      <Company job={job} files={files} full />
      <Contact job={job} />
      {job.notes && <Text title="Notes">{job.notes}</Text>}
      <Planned job={job} />
      {!detailed(job) && !others.length && <p>No other details yet.</p>}
      <div className="actions">
        <button onClick={() => edit(job)}>
          <Pencil />
          Edit
        </button>
        <button className="primary" onClick={close}>
          Close
        </button>
      </div>
    </div>
  );
}

function Card({
  job,
  view,
  edit,
  change,
  followUp,
  addRound,
  checklist,
  files,
}) {
  const others = job.rounds.filter((r) => r.rid !== job.rid);
  const quiet = noReply(job);
  const [Icon, title, hint] = quiet?.due
    ? [Hourglass, quiet.text, "Follow up or move on"]
    : needsThanks(job)
      ? [Mail, "Say thank you", "Send a message or set a reminder"]
      : [];
  return (
    <section className="iv">
      <div className="heading">
        <button
          className="who"
          aria-label={"View " + job.company}
          onClick={() => view(job)}
        >
          <Who job={job} />
        </button>
        <StatusPick job={job} change={change} />
      </div>
      <Slot job={job} edit={edit} />
      {Icon && (
        <button className="thanks" onClick={() => followUp(job)}>
          <Icon />
          <span>
            <b>{title}</b>
            <small>{hint}</small>
          </span>
        </button>
      )}
      <Facts job={job} edit={edit} />
      {!!others.length && (
        <div className="text">
          <h3>Other rounds</h3>
          <div className="chips">
            {others.map((r) => {
              const one = withRound(job, r);
              return (
                <button key={r.rid} onClick={() => view(one)}>
                  <span>
                    {roundTitle(one)}
                    <small>
                      {r.ivDate
                        ? fmt(r.ivDate) + " · " + relative(r.ivDate)
                        : "No date"}
                    </small>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <Company job={job} files={files} />
      <div className="foot">
        <button className="link" onClick={() => view(job)}>
          <Eye />
          View details
        </button>
        <button className="link" onClick={() => edit(job)}>
          <Pencil />
          {detailed(job) ? "Edit" : "Add details"}
        </button>
        {(job.ivDate || interviewOver(job)) && (
          <button className="link" onClick={() => addRound(job)}>
            <Plus />
            Add round
          </button>
        )}
        <ChecklistButton job={job} open={checklist} />
        <Remind job={job} open={followUp} long />
        {job.followed && (
          <small>Followed up {relative(job.followed).toLowerCase()}</small>
        )}
      </div>
    </section>
  );
}

// jobs come from current(), so each has its next or last round on top
export function Interviews({ jobs, ...tools }) {
  const at = (j) => (j.ivDate || "") + (j.ivTime || "");
  const all = jobs
    .filter(hasInterview)
    .sort((a, b) => at(a).localeCompare(at(b)));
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
              <Card key={j.id} job={j} {...tools} />
            ))}
          </div>
        </div>
      ),
  );
}

// Choose an earlier application, or type a company that isn't on the list
function Target({ choices }) {
  const [fresh, setFresh] = useState(!choices.length);
  const [id, setId] = useState("");
  const again = choices.some(
    (j) => j.id === Number(id) && roundsOf(j).some((r) => r.ivDate),
  );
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
          <select
            name="target"
            required
            value={id}
            onChange={(e) => setId(e.target.value)}
          >
            <option value="" disabled>
              Choose an application
            </option>
            {choices.map((j) => (
              <option key={j.id} value={j.id}>
                {j.company} · {j.role} ({j.status})
              </option>
            ))}
          </select>
          {again && (
            <small>
              This company already has an interview, so this becomes its next
              round.
            </small>
          )}
        </label>
      )}
    </>
  );
}

// jobs: adds an interview to one of them or to a new company.
// round: adds one more round to this job, so what is the same for every round is left out
export function InterviewForm({
  job,
  jobs,
  round,
  save,
  remove,
  close,
  files,
}) {
  const [links, setLinks] = useState(
    job.links?.length ? job.links : [{ name: "", url: "" }],
  );
  const [kept, setKept] = useState(job.files || []);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const fresh = useFresh();
  const setLink = (i, change) =>
    setLinks(links.map((l, n) => (n === i ? { ...l, ...change } : l)));
  async function attach(input) {
    const picked = [...input.files];
    input.value = "";
    const problem = picked.map(fileProblem).find(Boolean) || "";
    setError(
      problem.endsWith("5 MB.")
        ? problem + " Add a link to it instead."
        : problem,
    );
    setAdding(true);
    try {
      for (const f of picked) {
        if (fileProblem(f)) continue;
        const item = await fresh.add(f);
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
      ivName: v.ivName.trim(),
      ivDate: v.ivDate,
      ivTime: v.ivTime,
      ivType: v.ivType,
      ivWhere:
        v.ivType !== "In person" && /^[\w-]+(\.[\w-]+)+\//.test(where)
          ? webLink(where) || where
          : where,
      ivWho: v.ivWho.trim(),
      prep: v.prep.trim(),
      ...(v.went != null && { went: v.went.trim() }),
    };
    const shared = !round && {
      about: v.about.trim(),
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
    if (save(details, shared, target)) fresh.keep(kept);
  }
  return (
    <form onSubmit={submit}>
      {jobs ? (
        <Target
          choices={[...jobs].sort((a, b) => b.day.localeCompare(a.day))}
        />
      ) : (
        <p className="lead">
          <b>{job.company}</b> · {job.role}
          {!round && roundTitle(job) && <small>{roundTitle(job)}</small>}
        </p>
      )}
      <label>
        Round name (optional)
        <input
          name="ivName"
          maxLength="60"
          list="round-names"
          autoComplete="off"
          placeholder="Phone call, technical test, final…"
          defaultValue={job.ivName}
        />
        <datalist id="round-names">
          {[
            "Phone screening",
            "HR interview",
            "Technical interview",
            "Test or task",
            "Final interview",
          ].map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      </label>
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
        To prepare
        <textarea
          name="prep"
          rows="3"
          placeholder="Questions to ask, things to bring or practise"
          defaultValue={job.prep}
        />
      </label>
      {!jobs && !round && (job.went || interviewOver(job)) && (
        <label>
          How it went
          <textarea
            name="went"
            ref={job.focus === "went" ? first : undefined}
            rows="3"
            placeholder="What they asked, what went well, what they said comes next"
            defaultValue={job.went}
          />
        </label>
      )}
      {!round && (
        <>
          <label>
            About the company
            <textarea
              name="about"
              rows="3"
              placeholder="What they do, size, why you like them"
              defaultValue={job.about}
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
            <small>
              Job description, portfolio or a test, up to 5 MB each.
            </small>
          </fieldset>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        {remove && (
          <button type="button" aria-label="Remove round" onClick={remove}>
            <Trash2 />
          </button>
        )}
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button className="primary" disabled={adding}>
          {jobs ? "Add interview" : round ? "Add round" : "Save details"}
        </button>
      </div>
    </form>
  );
}
