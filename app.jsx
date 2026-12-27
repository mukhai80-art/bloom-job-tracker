import { useAccount, useTracker, parseBackup } from "./cloud.js";
import React, { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  BriefcaseBusiness,
  CalendarDays,
  Settings,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  Plus,
  Send,
  MessagesSquare,
  Trophy,
  Pencil,
  X,
  Search,
  Trash2,
  Download,
} from "lucide-react";
import {
  Agenda,
  Logo,
  Remind,
  StatusPick,
  date,
  eventsOf,
  fmt,
  hasInterview,
  isInterview,
  needsThanks,
  stages,
  statusChange,
} from "./shared.jsx";
import { Calendar } from "./calendar.jsx";
import { FollowUp } from "./followup.jsx";
import { InterviewForm, Interviews, InterviewView } from "./interviews.jsx";
import { useFiles } from "./files.js";
import "@fontsource-variable/dm-sans";
import "./style.css";

const initial = { name: "Eiyra", goal: 8, jobs: [] };
function App() {
  const account = useAccount();
  return <Tracker key={account.user?.uid || "guest"} cloud={account} />;
}
function Tracker({ cloud }) {
  const { data, status, conflict, resolve, retry, pending, dirty, persist } =
    useTracker(cloud, initial);
  const { user, toggle, message } = cloud;
  const changeAccount = () => {
    if (
      user &&
      dirty &&
      !confirm(
        "Unsynced changes will stay on this device until you sign back in. Sign out?",
      )
    )
      return;
    toggle();
  };
  async function restore(file) {
    if (!file || pending) return;
    try {
      const backup = parseBackup(await file.text());
      if (
        confirm(
          "Replace this tracker with the backup" +
            (user ? " and sync it to " + user.email : "") +
            "?",
        )
      )
        save(backup);
    } catch {
      alert("Select a valid Bloom JSON backup.");
    }
  }
  const { jobs, name, goal } = data;
  const [page, go] = useState(0),
    [modal, open] = useState(""),
    [draft, edit] = useState({}),
    [filter, choose] = useState("All statuses"),
    [query, search] = useState(""),
    [toast, say] = useState(null);
  const files = useFiles(cloud, jobs);
  const hide = useRef();
  function tell(text, label, act) {
    clearTimeout(hide.current);
    say({ text, label, act });
    hide.current = setTimeout(() => say(null), 8000);
  }
  const today = date(),
    submitted = (j) => j.status !== "Saved" && !j.direct, // direct: the company came without an application
    applied = jobs.filter(submitted),
    week = applied.filter((j) => j.day >= date(-6) && j.day <= today).length,
    percent = Math.round((100 * week) / goal);
  const titles = ["Overview", "Applications", "Interviews", "Calendar"];
  const visible = jobs
    .filter(
      (j) =>
        !page ||
        ((filter === "All statuses" ||
          filter === j.status ||
          (filter === "Submitted" && submitted(j))) &&
          (j.company + " " + j.role)
            .toLowerCase()
            .includes(query.trim().toLowerCase())),
    )
    .sort((a, b) => b.day.localeCompare(a.day));
  const events = eventsOf(jobs);
  // Late follow-ups stay on the list until they are done
  const upcoming = events.filter((e) => !e.done && (e.late || e.day >= today));
  function save(changes) {
    const value = { ...data, ...changes };
    const ok = persist(value);
    if (ok) open("");
    return ok;
  }
  const update = (id, change) =>
    save({ jobs: jobs.map((j) => (j.id === id ? { ...j, ...change } : j)) });
  function show(name, j) {
    edit(j);
    open(name);
  }
  function setStatus(j, status) {
    const change = statusChange(j, status),
      now = { ...j, ...change };
    if (!update(j.id, change)) return;
    if (status === "Interview" && !j.ivDate)
      tell(j.company + " wants to interview you!", "Add details", () =>
        editInterview(now),
      );
    else if (status === "Done" && needsThanks(now))
      tell("Interview done.", "Send a thank-you", () => followUp(now));
    else say(null);
  }
  // After saving a date, offer a reminder for once the interview is over
  function saved(j) {
    if (j.ivDate && !j.next && j.status === "Interview")
      tell("Interview saved.", "Set a follow-up", () => followUp(j));
    return true;
  }
  // For an earlier application, or for a company that isn't on the list yet
  function addInterview(details, target) {
    const j = jobs.find((x) => x.id === target.id);
    if (!j) {
      const item = {
        ...target,
        ...details,
        id: Date.now(),
        status: "Interview",
        day: today,
        direct: true,
      };
      return save({ jobs: [item, ...jobs] }) && saved(item);
    }
    const change = {
      // blank boxes don't wipe what was already saved
      ...Object.fromEntries(Object.entries(details).filter(([, v]) => v)),
      status: "Interview",
      links: [...(j.links || []), ...details.links],
      files: [...(j.files || []), ...details.files],
    };
    if (isInterview(j)) {
      change.ivDate ||= j.next;
      change.next = change.action = "";
    }
    return update(j.id, change) && saved({ ...j, ...change });
  }
  function followed(j) {
    const done = { followed: today, next: "", action: "" };
    if (update(j.id, done))
      tell("Follow-up done.", "Set another reminder", () =>
        show("Follow up", { ...j, ...done }),
      );
  }
  const pick = (e) =>
    show(e.kind === "Interview" ? "Interview details" : "Follow up", e.job);
  const editInterview = (j) => show("Edit interview", j);
  function navigate(i, status = "All statuses") {
    go(i);
    choose(status);
    search("");
    say(null);
  }
  function job(j) {
    // A new application comes with a reminder one week later
    show(j?.id ? "Edit application" : "Add application", {
      day: today,
      status: "Applied",
      next: date(7),
      ...j,
    });
  }
  function submit(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.target));
    if (modal === "Settings") {
      save({ name: values.name.trim(), goal: Number(values.goal) });
      return;
    }
    if (modal === "Weekly goal") {
      save({ goal: Number(values.goal) });
      return;
    }
    const change = {
      ...values,
      role: values.role.trim(),
      company: values.company.trim(),
      action: values.action.trim(),
      sample: undefined,
    };
    if (draft.id)
      return update(draft.id, {
        ...change,
        ...statusChange(draft, change.status),
      });
    const item = { ...change, id: Date.now() };
    if (!save({ jobs: [item, ...jobs] })) return;
    choose("All statuses");
    search("");
    if (item.status === "Interview")
      tell(item.company + " added.", "Add interview details", () =>
        editInterview(item),
      );
  }
  const add = (
    <button
      className="primary"
      onClick={() => (page === 2 ? show("Add interview", {}) : job())}
    >
      <Plus size={19} />
      {page === 2 ? "Add interview" : "Add application"}
    </button>
  );
  const followUp = (j) => show("Follow up", j);
  const list = (
    <section className={"list" + (page ? " full" : "")}>
      <div className="heading">
        {!page ? (
          <>
            <h2>Recent applications</h2>
            <button className="link" onClick={() => navigate(1)}>
              View all <ArrowRight />
            </button>
          </>
        ) : (
          <>
            <label className="search">
              <Search />
              <input
                type="search"
                placeholder="Search company or role"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <select
              aria-label="Filter status"
              value={filter}
              onChange={(e) => choose(e.target.value)}
            >
              {["All statuses", "Submitted", ...stages].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </>
        )}
      </div>
      <div className="row labels">
        <span>Company</span>
        <span>Position</span>
        <span>Status</span>
        {!!page && <span>Follow up</span>}
        <span>Date</span>
      </div>
      {visible.slice(0, page ? undefined : 5).map((j) => (
        <div className="row" key={j.id}>
          <button className="name" onClick={() => job(j)}>
            <Logo company={j.company} />
            {j.company}
          </button>
          <span className="role">{j.role}</span>
          <StatusPick job={j} change={setStatus} />
          {!!page && <Remind job={j} open={followUp} />}
          <span className="on">{fmt(j.day)}</span>
          <button
            className="open"
            aria-label={"Edit " + j.company}
            onClick={() => job(j)}
          >
            <ChevronRight />
          </button>
        </div>
      ))}
      {!visible.length && (
        <p>
          {jobs.length
            ? "No matching applications."
            : "Add your first application to start tracking."}
        </p>
      )}
    </section>
  );
  const account = () => open("Settings");
  return (
    <>
      <header>
        <div className="wrap bar">
          <button className="brand" onClick={() => navigate(0)}>
            <svg viewBox="-20 -20 40 40" width="38">
              {[0, 60, 120, 180, 240, 300].map((a) => (
                <ellipse
                  key={a}
                  cy="-10"
                  rx="7.5"
                  ry="9.5"
                  transform={"rotate(" + a + ")"}
                  fill="#ff85a3"
                />
              ))}
              <circle r="6" fill="#ffdc71" />
            </svg>
            Bloom
          </button>
          <nav>
            {[
              LayoutDashboard,
              BriefcaseBusiness,
              MessagesSquare,
              CalendarDays,
            ].map((Icon, i) => (
              <button
                key={i}
                className={page === i ? "active" : ""}
                onClick={() => navigate(i)}
              >
                <Icon />
                {titles[i]}
              </button>
            ))}
          </nav>
          <div className="account">
            <button aria-label="Settings" onClick={account}>
              <Settings size={21} />
            </button>
            <button onClick={account}>
              <b>{name[0].toUpperCase()}</b>
              {name}
              <ChevronDown />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {!page ? (
          <>
            <div className="hero">
              <div className="date">
                <CalendarDays />
                {fmt(today, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </div>
              <h1>
                Hello, {name}!{" "}
                <svg width="36" viewBox="0 0 36 34">
                  <path
                    fill="#ff7899"
                    d="M18 32C-12 11 5-6 17 7C31-8 47 12 18 32Z"
                  />
                </svg>
              </h1>
              <div>Every application is a step closer. Keep going!</div>
              {add}
            </div>
            <div className="stats">
              {[BriefcaseBusiness, Send, MessagesSquare, Trophy].map(
                (Icon, i) => (
                  <button
                    key={i}
                    onClick={() =>
                      i === 2
                        ? navigate(2)
                        : navigate(1, i ? stages[i - 1] : "Submitted")
                    }
                  >
                    <i>
                      <Icon size={24} />
                    </i>
                    <span>
                      {
                        [
                          "Total applications",
                          "Applied",
                          "Interviews",
                          "Offers",
                        ][i]
                      }
                      <b>
                        {i
                          ? jobs.filter(
                              (j) =>
                                j.status === stages[i - 1] ||
                                (i === 2 &&
                                  j.status === "Done" &&
                                  hasInterview(j)),
                            ).length
                          : applied.length}
                      </b>
                    </span>
                  </button>
                ),
              )}
            </div>
            <div className="grid">
              {list}
              <aside>
                <section>
                  <div className="heading">
                    <h2>Weekly goal</h2>
                    <button
                      aria-label="Edit weekly goal"
                      onClick={() => open("Weekly goal")}
                    >
                      <Pencil />
                    </button>
                  </div>
                  <div className="progress">
                    <div
                      className="ring"
                      style={{ "--p": Math.min(percent, 100) + "%" }}
                    >
                      <b>{percent}%</b>
                    </div>
                    <div>
                      <b>
                        {week} of {goal} applications
                      </b>
                      <small>Last 7 days</small>
                      <em>
                        {week >= goal
                          ? "You hit your goal!"
                          : goal - week + " more to go!"}
                      </em>
                    </div>
                  </div>
                </section>
                <section>
                  <div className="heading">
                    <h2>Upcoming</h2>
                    <button className="link" onClick={() => navigate(3)}>
                      Calendar <ArrowRight />
                    </button>
                  </div>
                  <Agenda items={upcoming.slice(0, 4)} pick={pick} />
                </section>
              </aside>
            </div>
          </>
        ) : (
          <>
            <div className="title">
              <h1>{titles[page]}</h1>
              {add}
            </div>
            {page === 1 && list}
            {page === 2 && (
              <Interviews
                jobs={jobs}
                view={(j) => show("Interview details", j)}
                edit={editInterview}
                change={setStatus}
                followUp={followUp}
                files={files}
              />
            )}
            {page === 3 && (
              <Calendar
                events={events}
                pick={pick}
                add={(day) => job({ next: day })}
              />
            )}
          </>
        )}
        <footer>
          {jobs.some((j) => j.sample) && (
            <button onClick={() => open("Clear sample data?")}>
              Clear sample data
            </button>
          )}
          <button onClick={account}>{status}</button>
        </footer>
      </main>
      {toast && !modal && (
        <div className="toast" role="status">
          {toast.text}
          <button
            onClick={() => {
              say(null);
              toast.act();
            }}
          >
            {toast.label}
          </button>
          <button aria-label="Dismiss" onClick={() => say(null)}>
            <X />
          </button>
        </div>
      )}
      {modal && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => open("")}
        >
          <div className="heading">
            <h2>{modal}</h2>
            <button aria-label="Close" onClick={() => open("")}>
              <X />
            </button>
          </div>
          {modal === "Interview details" ? (
            <InterviewView
              job={draft}
              files={files}
              edit={() => editInterview(draft)}
              close={() => open("")}
            />
          ) : modal === "Edit interview" ? (
            <InterviewForm
              job={draft}
              files={files}
              save={(change) => {
                // a new date ahead means another interview is coming
                if (
                  draft.status === "Done" &&
                  change.ivDate !== draft.ivDate &&
                  change.ivDate >= today
                )
                  change.status = "Interview";
                return (
                  update(draft.id, change) && saved({ ...draft, ...change })
                );
              }}
              close={() => open("")}
            />
          ) : modal === "Add interview" ? (
            <InterviewForm
              job={draft}
              jobs={jobs}
              files={files}
              save={addInterview}
              close={() => open("")}
            />
          ) : modal === "Follow up" ? (
            <FollowUp
              job={draft}
              name={name}
              save={(change) => update(draft.id, change)}
              done={() => followed(draft)}
            />
          ) : modal.endsWith("?") ? (
            <div>
              <p>
                {modal.startsWith("Clear")
                  ? "Remove sample applications and keep your own entries?"
                  : "Remove this application with its reminders, interview details and files?"}
              </p>
              <button
                className="primary"
                onClick={() => {
                  const gone = (j) =>
                    modal.startsWith("Clear") ? j.sample : j.id === draft.id;
                  if (save({ jobs: jobs.filter((j) => !gone(j)) }))
                    files.remove(
                      jobs.filter(gone).flatMap((j) => j.files || []),
                    );
                }}
              >
                Confirm
              </button>
            </div>
          ) : (
            <>
              {modal === "Settings" && (
                <div className="sync">
                  <b>{user?.email || "Sync across devices"}</b>
                  <span role="status">{message || status}</span>
                  {toggle && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={changeAccount}
                    >
                      {user ? "Sign out" : "Sign in with Google"}
                    </button>
                  )}
                  {!user && (
                    <small>
                      Guest records stay here. Download a backup to transfer
                      them after sign-in.
                    </small>
                  )}
                  {retry && <button onClick={retry}>Retry connection</button>}
                  {conflict && (
                    <>
                      <button onClick={() => resolve(true)}>
                        Use cloud copy
                      </button>
                      <button onClick={() => resolve(false)}>
                        Keep device copy
                      </button>
                    </>
                  )}
                </div>
              )}
              <form onSubmit={submit}>
                {["Settings", "Weekly goal"].includes(modal) ? (
                  <>
                    {modal === "Settings" && (
                      <label>
                        First name
                        <input
                          required
                          pattern=".*\S.*"
                          maxLength="20"
                          name="name"
                          defaultValue={name}
                        />
                      </label>
                    )}
                    <label>
                      Application goal for the last 7 days
                      <input
                        name="goal"
                        type="number"
                        required
                        min="1"
                        max="500"
                        defaultValue={goal}
                      />
                    </label>
                    {modal === "Settings" && (
                      <>
                        <label>
                          Restore backup
                          <input
                            type="file"
                            accept=".json"
                            onChange={(e) => restore(e.target.files[0])}
                          />
                        </label>
                        <a
                          download="bloom.json"
                          href={
                            "data:application/json;charset=utf-8," +
                            encodeURIComponent(JSON.stringify(data))
                          }
                        >
                          <Download />
                          Download backup
                        </a>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <label>
                      Company
                      <input
                        name="company"
                        pattern=".*\S.*"
                        required
                        defaultValue={draft.company}
                      />
                    </label>
                    <label>
                      Position
                      <input
                        name="role"
                        required
                        pattern=".*\S.*"
                        defaultValue={draft.role}
                      />
                    </label>
                    <div className="pair">
                      <label>
                        Status
                        <select name="status" defaultValue={draft.status}>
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
                          defaultValue={draft.day}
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
                        defaultValue={draft.url}
                      />
                    </label>
                    <div className="pair">
                      <label>
                        Remind me to
                        <input
                          name="action"
                          maxLength="60"
                          placeholder="Follow up"
                          defaultValue={draft.action}
                        />
                      </label>
                      <label>
                        On
                        <input
                          name="next"
                          type="date"
                          defaultValue={draft.next}
                        />
                      </label>
                    </div>
                    {modal === "Add application" && draft.next === date(7) && (
                      <small>
                        Set to one week from now. Clear the date if you don’t
                        want a reminder.
                      </small>
                    )}
                    <label>
                      Notes
                      <textarea name="notes" defaultValue={draft.notes} />
                    </label>
                    {draft.url && (
                      <a href={draft.url} target="_blank" rel="noreferrer">
                        Open job posting
                      </a>
                    )}
                  </>
                )}
                <div className="actions">
                  {modal === "Edit application" && (
                    <button
                      type="button"
                      aria-label="Delete"
                      onClick={() => open("Delete application?")}
                    >
                      <Trash2 />
                    </button>
                  )}
                  <button type="button" onClick={() => open("")}>
                    Cancel
                  </button>
                  <button className="primary">
                    {modal === "Add application" ? modal : "Save changes"}
                  </button>
                </div>
              </form>
            </>
          )}
        </dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
