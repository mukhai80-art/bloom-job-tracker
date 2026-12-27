import { useAccount, useTracker, parseBackup } from "./cloud.js";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  BriefcaseBusiness,
  CalendarDays,
  Settings,
  ChevronDown,
  ChevronLeft,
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
import "@fontsource-variable/dm-sans";
import "./style.css";

const date = (offset = 0, base = new Date()) => {
  let d = new Date(base);
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
const fmt = (v, options = { month: "short", day: "numeric" }) =>
  new Date(v + "T12:00").toLocaleDateString("en-US", options);
const stages = ["Applied", "Interview", "Offer", "Rejected", "Saved"];
const examples = [
  ["Google", "UX Designer", 1, 1],
  ["Spotify", "Product Designer", 0],
  ["Figma", "UI Designer", 0, 3],
  ["Notion", "Product Designer", 1, 5],
  ["Airbnb", "Visual Designer", 2],
  ["Linear", "UX Designer", 0],
  ["Canva", "Graphic Designer", 3],
  ["Stripe", "Designer", 0],
  ["Slack", "Product Designer", 1],
  ["Uber", "UX Designer", 3],
  ["Netflix", "UI Designer", 0],
  ["Pinterest", "Product Designer", 0],
].map(([company, role, s, event], i) => ({
  company,
  role,
  status: stages[s],
  day: date(i < 5 ? -i : -i - 3),
  next: event ? date(event) : "",
  action: event ? (s ? "Interview" : "Follow up") : "",
  id: i + 1,
  sample: true,
}));
const initial = { name: "Mia", goal: 8, jobs: examples };
function Logo({ company }) {
  let icon = {
    Google: (
      <svg viewBox="0 0 24 24">
        <path
          fill="#4285f4"
          d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.2a5.4 5.4 0 0 1-2.3 3.5v3h3.8c2.2-2 3.3-5 3.3-8.7Z"
        />
        <path
          fill="#34a853"
          d="M12 23.5c3.1 0 5.7-1 7.7-2.5l-3.8-3c-3.5 2.2-8.8.9-10.4-3.8H1.6v3A11.5 11.5 0 0 0 12 23.5"
        />
        <path
          fill="#fbbc05"
          d="M5.5 14.2a7 7 0 0 1 0-4.4v-3H1.6a11.5 11.5 0 0 0 0 10.4Z"
        />
        <path
          fill="#ea4335"
          d="M5.5 9.8C7 5.4 12.4 3.6 16.2 7l3.5-3.4A11.5 11.5 0 0 0 1.6 6.8Z"
        />
      </svg>
    ),
    Spotify: (
      <svg viewBox="0 0 30 30">
        <circle cx="15" cy="15" r="15" fill="#1ed760" />
        {[10, 15, 20].map((y, i) => (
          <path
            key={y}
            d={`M${5 + i * 1.5} ${y} Q15 ${y - 3} ${25 - i * 1.5} ${y + 2}`}
            fill="none"
            stroke="#111"
            strokeWidth={3 - i * 0.5}
            strokeLinecap="round"
          />
        ))}
      </svg>
    ),
    Figma: (
      <svg viewBox="0 0 30 30">
        <path fill="#f24e1e" d="M15 0H10a5 5 0 0 0 0 10h5" />
        <path fill="#ff7262" d="M15 0h5a5 5 0 0 1 0 10h-5" />
        <path fill="#a259ff" d="M15 10H10a5 5 0 0 0 0 10h5" />
        <circle cx="20" cy="15" r="5" fill="#1abcfe" />
        <path fill="#0acf83" d="M15 20H10a5 5 0 1 0 5 5" />
      </svg>
    ),
    Notion: (
      <b
        style={{
          font: "bold 21px Georgia",
          border: "2px solid",
          padding: "0 3px",
          transform: "rotate(-6deg)",
          color: "black",
        }}
      >
        N
      </b>
    ),
    Airbnb: (
      <svg viewBox="0 0 30 30">
        <path
          d="M15 22C2 36 0 23 5 15L11 4Q15-2 19 4L26 18C31 30 21 30 15 22C2 6 28 6 15 22Z"
          fill="none"
          stroke="#ff5266"
          strokeWidth="2.4"
        />
      </svg>
    ),
  }[company];
  return (
    <span className="logo">
      {React.isValidElement(icon) ? icon : company[0]?.toUpperCase()}
    </span>
  );
}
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
    [month, move] = useState(0),
    [selected, select] = useState("");
  const today = date(),
    applied = jobs.filter((j) => j.status !== "Saved"),
    week = applied.filter((j) => j.day >= date(-6) && j.day <= today).length,
    percent = Math.round((100 * week) / goal);
  const titles = ["Overview", "Applications", "Calendar"];
  const visible = jobs
    .filter(
      (j) =>
        !page ||
        ((filter === "All statuses" ||
          filter === j.status ||
          (filter === "Submitted" && j.status !== "Saved")) &&
          (j.company + " " + j.role)
            .toLowerCase()
            .includes(query.trim().toLowerCase())),
    )
    .sort((a, b) => b.day.localeCompare(a.day));
  const events = jobs
    .filter((j) => j.next)
    .sort((a, b) => a.next.localeCompare(b.next));
  const first = new Date(
    new Date().getFullYear(),
    new Date().getMonth() + month,
    1,
  );
  function save(changes) {
    const value = { ...data, ...changes };
    if (persist(value)) open("");
  }
  function navigate(i, status = "All statuses") {
    go(i);
    choose(status);
    search("");
    select("");
    move(0);
  }
  function job(j = { day: today, status: "Applied", next: selected }) {
    edit(j);
    open(j.id ? "Edit application" : "Add application");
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
    const item = {
      ...values,
      role: values.role.trim(),
      company: values.company.trim(),
      id: draft.id || Date.now(),
    };
    save({ jobs: [item, ...jobs.filter((j) => j.id !== item.id)] });
    choose("All statuses");
    search("");
  }
  const add = (
    <button className="primary" onClick={() => job()}>
      <Plus size={19} />
      Add application
    </button>
  );
  const list = (
    <section className="list">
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
        <span>Date</span>
      </div>
      {visible.slice(0, page ? undefined : 5).map((j) => (
        <button className="row" key={j.id} onClick={() => job(j)}>
          <strong>
            <Logo company={j.company} />
            {j.company}
          </strong>
          <span>{j.role}</span>
          <span className={"badge " + j.status}>{j.status}</span>
          <span>{fmt(j.day)}</span>
          <ChevronRight />
        </button>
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
  function agenda(items) {
    return items.length ? (
      items.map((j) => (
        <button key={j.id} className="event" onClick={() => job(j)}>
          <span className="when">
            {fmt(j.next, { month: "short" })}
            <b>{Number(j.next.slice(-2))}</b>
          </span>
          <span>
            <b>
              {j.action || "Follow up"} · {j.company}
            </b>
            <small>{j.role}</small>
          </span>
          <ChevronRight />
        </button>
      ))
    ) : (
      <p>No events scheduled.</p>
    );
  }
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
            {[LayoutDashboard, BriefcaseBusiness, CalendarDays].map(
              (Icon, i) => (
                <button
                  key={i}
                  className={page === i ? "active" : ""}
                  onClick={() => navigate(i)}
                >
                  <Icon />
                  {titles[i]}
                </button>
              ),
            )}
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
                    onClick={() => navigate(1, i ? stages[i - 1] : "Submitted")}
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
                          ? jobs.filter((j) => j.status === stages[i - 1])
                              .length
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
                    <button className="link" onClick={() => navigate(2)}>
                      Calendar <ArrowRight />
                    </button>
                  </div>
                  {agenda(events.filter((j) => j.next >= today).slice(0, 3))}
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
            {page === 1 ? (
              list
            ) : (
              <div className="grid">
                <section className="calendar">
                  <div className="heading">
                    <button
                      aria-label="Previous month"
                      onClick={() => {
                        move(month - 1);
                        select("");
                      }}
                    >
                      <ChevronLeft />
                    </button>
                    <h2>
                      {fmt(date(0, first), { month: "long", year: "numeric" })}
                    </h2>
                    <button
                      aria-label="Next month"
                      onClick={() => {
                        move(month + 1);
                        select("");
                      }}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                  <div className="days">
                    {"SMTWTFS".split("").map((d, i) => (
                      <b key={i}>{d}</b>
                    ))}
                    {Array.from({ length: first.getDay() }, (_, i) => (
                      <span key={i} />
                    ))}
                    {Array.from(
                      {
                        length: new Date(
                          first.getFullYear(),
                          first.getMonth() + 1,
                          0,
                        ).getDate(),
                      },
                      (_, i) => {
                        const d = date(i, first);
                        return (
                          <button
                            key={d}
                            className={
                              (selected === d ? "active " : "") +
                              (today === d ? "today" : "")
                            }
                            onClick={() => select(selected === d ? "" : d)}
                          >
                            {i + 1}
                            {events.some((j) => j.next === d) && <i />}
                          </button>
                        );
                      },
                    )}
                  </div>
                </section>
                <section>
                  <div className="heading">
                    <h2>{selected ? fmt(selected) : "This month"}</h2>
                  </div>
                  {agenda(
                    events.filter((j) =>
                      selected
                        ? j.next === selected
                        : j.next.startsWith(date(0, first).slice(0, 7)),
                    ),
                  )}
                </section>
              </div>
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
          {modal.endsWith("?") ? (
            <div>
              <p>
                {modal.startsWith("Clear")
                  ? "Remove sample applications and keep your own entries?"
                  : "Remove this application and its calendar event?"}
              </p>
              <button
                disabled={pending}
                className="primary"
                onClick={() =>
                  save({
                    jobs: jobs.filter((j) =>
                      modal.startsWith("Clear") ? !j.sample : j.id !== draft.id,
                    ),
                  })
                }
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
                        Next step
                        <input
                          name="action"
                          placeholder="Follow up"
                          defaultValue={draft.action}
                        />
                      </label>
                      <label>
                        Calendar date
                        <input
                          name="next"
                          type="date"
                          defaultValue={draft.next}
                        />
                      </label>
                    </div>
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
                  <button disabled={pending} className="primary">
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
