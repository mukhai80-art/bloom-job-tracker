import { inAccount, parseBackup, useAccount, useTracker } from "./cloud.js";
import React, { useEffect, useRef, useState } from "react";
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
  Download,
  Kanban,
  List,
  ChartNoAxesColumn,
  Scale,
} from "lucide-react";
import {
  Agenda,
  Extra,
  Logo,
  Remind,
  Stars,
  StatusPick,
  addRound,
  current,
  date,
  eventsOf,
  fmt,
  followsOf,
  hasInterview,
  isInterview,
  needsThanks,
  noReply,
  reached,
  roundsOf,
  setRounds,
  stages,
  statusChange,
} from "./shared.jsx";
import { ApplicationForm } from "./application.jsx";
import { Board } from "./board.jsx";
import { Cheer, Meadow, feeling } from "./bunny.jsx";
import { Checklist, ChecklistButton } from "./checklist.jsx";
import { Compare } from "./compare.jsx";
import { Progress } from "./progress.jsx";
import { Calendar } from "./calendar.jsx";
import { FollowUp } from "./followup.jsx";
import {
  ApplicationView,
  InterviewForm,
  Interviews,
  InterviewView,
} from "./interviews.jsx";
import { filesOf, useFiles } from "./files.js";
import "@fontsource-variable/dm-sans";
import "./style.css";

const initial = { name: "Eiyra", goal: 8, jobs: [] };
function App() {
  const account = useAccount();
  return <Tracker key={account.user?.uid || "guest"} cloud={account} />;
}
function Tracker({ cloud }) {
  const {
    data,
    now,
    status,
    note,
    conflict,
    resolve,
    retry,
    pending,
    dirty,
    persist,
  } = useTracker(cloud, initial, (text, moved) =>
    tell(text, moved ? "View" : "Settings", () =>
      moved ? navigate(1) : open("Settings"),
    ),
  );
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
            (user?.email ? " and sync it to " + user.email : "") +
            "?",
        )
      )
        save(backup);
    } catch {
      alert("Select a valid Bloom JSON backup.");
    }
  }
  const { name, goal } = data;
  // Each with its next or last interview round on top. Only for showing:
  // changes are made to now().jobs, the saved list
  const jobs = data.jobs.map(current);
  const [page, go] = useState(0),
    [modal, open] = useState(""),
    [draft, edit] = useState({}),
    [filter, choose] = useState("All statuses"),
    [query, search] = useState(""),
    [view, setView] = useState("Table"),
    [order, setOrder] = useState(
      () => localStorage.getItem("bloom-sort") || "Newest first",
    ),
    [cheering, celebrate] = useState(0), // counts, so a second one starts over
    [toast, say] = useState(null);
  const files = useFiles(cloud, data.jobs);
  // A window that takes the place of a longer one starts at its top
  useEffect(() => {
    if (!document.activeElement?.matches("dialog :is(input, textarea, select)"))
      document.querySelector("dialog")?.scrollTo(0, 0);
  }, [modal]);
  const board = view === "Board",
    loved = order === "Favourites first";
  const hide = useRef(),
    calm = useRef();
  function cheer() {
    clearTimeout(calm.current);
    celebrate((n) => n + 1);
    calm.current = setTimeout(() => celebrate(0), 3200);
  }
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
  const found = jobs
    .filter(
      (j) =>
        !page ||
        (j.company + " " + j.role)
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        (page && loved ? (b.stars || 0) - (a.stars || 0) : 0) ||
        b.day.localeCompare(a.day),
    );
  const visible = found.filter(
    (j) =>
      !page ||
      filter === "All statuses" ||
      filter === j.status ||
      (filter === "Submitted" && submitted(j)) ||
      (filter === "No reply" && noReply(j)?.due),
  );
  const silent = jobs
    .filter((j) => noReply(j)?.due)
    .sort((a, b) => noReply(b).days - noReply(a).days);
  const events = eventsOf(jobs);
  // Late follow-ups stay on the list until they are done
  const upcoming = events.filter((e) => !e.done && (e.late || e.day >= today));
  function save(changes) {
    const ok = persist({ ...now(), ...changes });
    if (ok) open("");
    return ok;
  }
  // Files are deleted once no job uses them any more
  function saveJobs(list) {
    const before = filesOf(now().jobs);
    if (!save({ jobs: list })) return false;
    const used = new Set(filesOf(list).map((f) => f.id));
    files.remove(before.filter((f) => !used.has(f.id)));
    return true;
  }
  const stored = (j) => now().jobs.find((x) => x.id === j.id);
  const update = (id, change) =>
    saveJobs(now().jobs.map((j) => (j.id === id ? { ...j, ...change } : j)));
  // Saved without closing the window it was changed in
  const put = (id, change) =>
    persist({
      ...now(),
      jobs: now().jobs.map((j) => (j.id === id ? { ...j, ...change } : j)),
    });
  const rate = (j, stars) => put(j.id, { stars });
  function show(name, j) {
    celebrate(0);
    edit(j);
    open(name);
  }
  function setStatus(j, status) {
    if (status === j.status) return;
    const change = statusChange(j, status);
    if (!update(j.id, change)) return;
    if (["Interview", "Offer"].includes(status)) cheer();
    if (status === "Offer") return tellOffer(j);
    const after = current({ ...j, ...change });
    if (status === "Interview" && !after.ivDate)
      tell(j.company + " wants to interview you!", "Add details", () =>
        editInterview(after),
      );
    else if (status === "Done" && needsThanks(after))
      tell("Interview done.", "Send a thank-you", () => followUp(after));
    else if (change.day)
      tell("Applied to " + j.company + " today.", "Undo", () =>
        update(j.id, { status: j.status, day: j.day }),
      );
    else say(null);
  }
  function tellOffer(j) {
    const more = now().jobs.filter((x) => x.status === "Offer").length > 1;
    tell(
      "You got an offer from " + j.company + "!",
      more ? "Compare offers" : "Add salary and benefits",
      () => {
        if (!more) return job({ ...j, status: "Offer", focus: "salary" });
        navigate(1);
        setView("Compare");
      },
    );
  }
  function moveOn(j) {
    const { status, doneOn, interviewed, reached } = j;
    if (update(j.id, statusChange(j, "Done")))
      tell("Moved on from " + j.company + ".", "Undo", () =>
        update(j.id, { status, doneOn, interviewed, reached }),
      );
  }
  // After saving a date, offer a reminder for once the interview is over
  function saved(item, was) {
    const j = current(item);
    if (j.status === "Interview" && was !== "Interview") cheer();
    if (j.ivDate && !j.next && j.status === "Interview")
      tell("Interview saved.", "Set a follow-up", () => followUp(j));
    return true;
  }
  // For an earlier application, or for a company that isn't on the list yet
  function addInterview(round, { about, links = [], files = [] }, target) {
    const j = stored(target);
    if (!j) {
      const item = {
        ...target,
        about,
        links,
        files,
        rounds: [{ rid: "first", ...round }],
        id: Date.now(),
        status: "Interview",
        day: today,
        direct: true,
      };
      return saveJobs([item, ...now().jobs]) && saved(item);
    }
    const older = isInterview(j);
    const change = {
      ...addRound(
        j,
        older ? { ...round, ivDate: round.ivDate || j.next } : round,
      ),
      // blank boxes don't wipe what was already saved
      about: about || j.about,
      links: [...(j.links || []), ...links],
      files: [...(j.files || []), ...files],
      ...(older && { next: "", action: "" }),
    };
    return update(j.id, change) && saved({ ...j, ...change }, j.status);
  }
  function editRound(round, shared) {
    const j = stored(draft) || draft;
    // a new date ahead means another interview is coming
    const again = round.ivDate !== draft.ivDate && round.ivDate >= today;
    const change = {
      ...shared,
      ...setRounds(
        roundsOf(j).map((r) =>
          r.rid === draft.rid
            ? { ...r, ...round, ...(again && { over: undefined }) }
            : r,
        ),
      ),
      ...(again && j.status === "Done" && statusChange(j, "Interview")),
    };
    return update(j.id, change) && saved({ ...j, ...change }, j.status);
  }
  function followed(j) {
    const done = {
      followed: today,
      follows: Math.max(1, followsOf(j) + (j.followed === today ? 0 : 1)),
      next: "",
      action: "",
    };
    if (update(j.id, done))
      tell("Follow-up done.", "Set another reminder", () =>
        show("Follow up", { ...j, ...done }),
      );
  }
  const pick = (e) =>
    e.kind === "Closing"
      ? details(e.job)
      : show(e.kind === "Interview" ? "Interview details" : "Follow up", e.job);
  const editInterview = (j) => show("Edit interview", j);
  function navigate(i, status = "All statuses") {
    go(i);
    choose(status);
    search("");
    say(null);
    celebrate(0);
    // A list picked on the Overview is always shown as a table
    setView(
      status === "All statuses" && localStorage.getItem("bloom-view") === "1"
        ? "Board"
        : "Table",
    );
  }
  function prefer(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {} // only a preference
  }
  function lay(out) {
    setView(out);
    if (out === "Board" || out === "Table")
      prefer("bloom-view", out === "Board" ? "1" : "");
  }
  // Opens to read. Only its Edit button leads to the form
  const details = (j) => (j.focus ? job(j) : show("Application details", j));
  function job(j) {
    if (j?.id) show("Edit application", j);
    // A new application comes with a reminder one week later
    else
      show("Add application", {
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
    save({ goal: Number(values.goal) });
  }
  function saveApplication(change) {
    if (draft.id) {
      const all = { ...statusChange(draft, change.status), ...change };
      if (!update(draft.id, all)) return false;
      // back to the message the contact person was needed for
      if (draft.focus === "contact")
        followUp(current({ ...draft, ...all, focus: undefined }));
      else if (
        change.status !== draft.status &&
        ["Interview", "Offer"].includes(change.status)
      ) {
        cheer();
        if (change.status === "Offer" && !change.salary)
          tellOffer({ ...draft, ...all });
      }
      return true;
    }
    const item = { ...change, id: Date.now() };
    if (!saveJobs([item, ...now().jobs])) return false;
    choose("All statuses");
    search("");
    if (["Interview", "Offer"].includes(item.status)) cheer();
    if (item.status === "Interview")
      tell(item.company + " added.", "Add interview details", () =>
        editInterview(current(item)),
      );
    return true;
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
  const checklist = (j) => show("Checklist", j);
  const listed = board || view === "Table";
  const tools = (
    <div className="heading tools">
      {listed && (
        <label className="search">
          <Search />
          <input
            type="search"
            placeholder="Search company or role"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      )}
      {view === "Table" && (
        <select
          aria-label="Filter status"
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          {["All statuses", "Submitted", "No reply", ...stages].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      )}
      {listed && (
        <select
          aria-label="Sort by"
          value={order}
          onChange={(e) => {
            setOrder(e.target.value);
            prefer("bloom-sort", e.target.value);
          }}
        >
          <option>Newest first</option>
          <option>Favourites first</option>
        </select>
      )}
      <div className="switch" role="group" aria-label="Show as">
        {[
          ["Table", List],
          ["Board", Kanban],
          ["Progress", ChartNoAxesColumn],
          ["Compare", Scale],
        ].map(([label, Icon]) => (
          <button
            key={label}
            aria-pressed={view === label}
            className={view === label ? "active" : ""}
            onClick={() => lay(label)}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>
    </div>
  );
  const elsewhere = !user && !jobs.length && inAccount(); // signed out
  const nothing = (
    <p>
      {jobs.length
        ? "No matching applications."
        : elsewhere
          ? "Your applications are in your Google account. "
          : note || "Add your first application to start tracking."}
      {elsewhere && toggle && (
        <button className="link" onClick={toggle}>
          Sign in to see them
        </button>
      )}
    </p>
  );
  const list = (
    <section className={"list" + (page ? " full" : "")}>
      {page ? (
        tools
      ) : (
        <div className="heading">
          <h2>Recent applications</h2>
          <button className="link" onClick={() => navigate(1)}>
            View all <ArrowRight />
          </button>
        </div>
      )}
      <div className="row labels">
        <span>Company</span>
        <span>Position</span>
        <span>Status</span>
        {!!page && <span>Follow up</span>}
        <span>Date</span>
      </div>
      {visible.slice(0, page ? undefined : 5).map((j) => {
        const quiet = noReply(j);
        return (
          <div className="row" key={j.id}>
            <button className="name" onClick={() => details(j)}>
              <Logo company={j.company} />
              {j.company}
            </button>
            <span className="role">
              {j.role}
              {!!page && (
                <>
                  <Extra job={j} />
                  <span className="marks">
                    <Stars job={j} rate={rate} />
                    <ChecklistButton job={j} open={checklist} />
                  </span>
                </>
              )}
            </span>
            <StatusPick job={j} change={setStatus} />
            {!!page && (
              <span className="next">
                <Remind job={j} open={followUp} />
                {quiet && (
                  <small className={quiet.due ? "quiet" : ""}>
                    {quiet.text}
                  </small>
                )}
              </span>
            )}
            <span className="on">{fmt(j.day)}</span>
            <button
              className="open"
              aria-label={"View " + j.company}
              onClick={() => details(j)}
            >
              <ChevronRight />
            </button>
          </div>
        );
      })}
      {!visible.length && nothing}
    </section>
  );
  const [mood, words] = feeling(jobs, applied, week >= goal);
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
              <Meadow mood={mood} sent={applied} />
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
              <div className="says">{words}</div>
              {add}
              {!!applied.length && (
                <small>
                  {applied.length === 1
                    ? "1 flower"
                    : applied.length + " flowers"}{" "}
                  in your meadow, one for each application
                </small>
              )}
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
                {!!silent.length && (
                  <section>
                    <div className="heading">
                      <h2>No reply yet</h2>
                      {silent.length > 3 && (
                        <button
                          className="link"
                          onClick={() => navigate(1, "No reply")}
                        >
                          View all {silent.length} <ArrowRight />
                        </button>
                      )}
                    </div>
                    {silent.slice(0, 3).map((j) => {
                      const { since, moveOn: enough } = noReply(j);
                      return (
                        <div className="nudge" key={j.id}>
                          <button className="who" onClick={() => followUp(j)}>
                            <strong>
                              <Logo company={j.company} />
                              <span>
                                {j.company}
                                <small>{since}</small>
                              </span>
                            </strong>
                          </button>
                          <button
                            className="link"
                            aria-label={
                              (enough ? "Move on from " : "Follow up with ") +
                              j.company
                            }
                            onClick={() => (enough ? moveOn : followUp)(j)}
                          >
                            {enough ? "Move on" : "Follow up"}
                          </button>
                        </div>
                      );
                    })}
                  </section>
                )}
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
            {page === 1 && view === "Table" && list}
            {page === 1 && !listed && tools}
            {page === 1 && view === "Progress" && (
              <Progress
                sent={applied}
                direct={jobs.filter((j) => j.direct && reached(j)).length}
              />
            )}
            {page === 1 && view === "Compare" && (
              <Compare
                jobs={jobs}
                open={details}
                change={setStatus}
                rate={rate}
              />
            )}
            {page === 1 && board && (
              <>
                {tools}
                {!found.length && nothing}
                <Board
                  jobs={found}
                  open={details}
                  change={setStatus}
                  followUp={followUp}
                  rate={rate}
                  checklist={checklist}
                  loved={loved}
                />
              </>
            )}
            {page === 2 && (
              <Interviews
                jobs={jobs}
                view={(j) => show("Interview details", j)}
                edit={editInterview}
                change={setStatus}
                followUp={followUp}
                checklist={checklist}
                addRound={(j) =>
                  show("Add round", {
                    id: j.id,
                    company: j.company,
                    role: j.role,
                  })
                }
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
      {!!cheering && !modal && <Cheer key={cheering} />}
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
          {modal === "Checklist" ? (
            <Checklist
              job={stored(draft)}
              save={(change) => put(draft.id, change)}
              close={() => open("")}
            />
          ) : modal === "Application details" ? (
            <ApplicationView
              job={stored(draft) && current(stored(draft))}
              files={files}
              edit={job}
              interview={(j) => show("Interview details", j)}
              checklist={checklist}
              close={() => open("")}
            />
          ) : modal === "Interview details" ? (
            <InterviewView
              job={draft}
              files={files}
              edit={editInterview}
              close={() => open("")}
            />
          ) : modal === "Edit interview" ? (
            <InterviewForm
              job={draft}
              files={files}
              save={editRound}
              remove={
                draft.rounds.length > 1
                  ? () => open("Remove this round?")
                  : undefined
              }
              close={() => open("")}
            />
          ) : modal === "Add round" ? (
            <InterviewForm
              round
              job={draft}
              files={files}
              save={(round) => addInterview(round, {}, draft)}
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
              moveOn={() => moveOn(draft)}
              addContact={() => job({ ...draft, focus: "contact" })}
            />
          ) : modal.endsWith("?") ? (
            <div>
              <p>
                {modal.startsWith("Clear")
                  ? "Remove sample applications and keep your own entries?"
                  : modal.startsWith("Remove")
                    ? "Its date, people and notes will be deleted. The other rounds stay."
                    : "Remove this application with its reminders, interview details and files?"}
              </p>
              <button
                className="primary"
                onClick={() => {
                  if (modal.startsWith("Remove"))
                    update(
                      draft.id,
                      setRounds(
                        roundsOf(stored(draft) || draft).filter(
                          (r) => r.rid !== draft.rid,
                        ),
                      ),
                    );
                  else
                    saveJobs(
                      now().jobs.filter((j) =>
                        modal.startsWith("Clear")
                          ? !j.sample
                          : j.id !== draft.id,
                      ),
                    );
                }}
              >
                Confirm
              </button>
            </div>
          ) : modal.endsWith("application") ? (
            <ApplicationForm
              job={draft}
              jobs={jobs}
              files={files}
              save={saveApplication}
              remove={() => open("Delete application?")}
              close={() => open("")}
            />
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
                      See your applications on all your devices. What you saved
                      in this browser moves to your account.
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
                <div className="actions">
                  <button type="button" onClick={() => open("")}>
                    Cancel
                  </button>
                  <button className="primary">Save changes</button>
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
