import React from "react";
import { ahead, date, interviewOver, reached, relative } from "./shared.jsx";

// What the bunny feels and says. jobs come from current(), sent are those applied for
export function feeling(jobs, sent, goalMet) {
  const offers = jobs.filter((j) => j.status === "Offer");
  if (offers.length)
    return [
      "party",
      offers.length > 1
        ? "You have " + offers.length + " offers! I’m so proud of you."
        : "You got an offer from " +
          offers[0].company +
          "! I’m so proud of you.",
    ];
  const [soon] = jobs
    .filter((j) => ahead(j))
    .sort((a, b) => (a.ivDate + a.ivTime).localeCompare(b.ivDate + b.ivTime));
  if (soon)
    return [
      "happy",
      "Interview with " +
        soon.company +
        " " +
        relative(soon.ivDate).toLowerCase() +
        ". You can do it!",
    ];
  const asked = jobs.find((j) => j.status === "Interview" && !interviewOver(j));
  if (asked) return ["happy", asked.company + " wants to interview you!"];
  if (goalMet) return ["happy", "You reached your weekly goal. Well done!"];
  if (sent.length && sent.every((j) => j.day < date(-6)))
    return ["sleepy", "Taking a rest is fine. I’m ready when you are."];
  return ["calm", "Every application is a step closer. Keep going!"];
}

const Arm = ({ d }) => (
  <>
    <path d={d} strokeWidth="25" fill="none" />
    <path d={d} strokeWidth="18.5" stroke="#fffdf6" fill="none" />
  </>
);
const eyes = {
  calm: (
    <g fill="#57363b" stroke="none">
      <ellipse cx="418" cy="107" rx="4.6" ry="6" />
      <ellipse cx="485" cy="107" rx="4.6" ry="6" />
    </g>
  ),
  happy: <path fill="none" d="M410 110q8-11 16 0M477 110q8-11 16 0" />,
  sleepy: <path fill="none" d="M410 106q8 7 16 0M477 106q8 7 16 0" />,
};
export function Bunny({ mood }) {
  const glad = mood === "happy" || mood === "party";
  return (
    <g className={"bunny " + mood}>
      <ellipse cx="457" cy="218" rx="90" ry="9" fill="#ed8ca7" />
      <g
        className="hop"
        stroke="#633d41"
        strokeWidth="3.4"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="#fffdf6"
      >
        <circle cx="523" cy="182" r="15" />
        {glad && (
          <g className="wave">
            <Arm d="M418 168Q388 156 377 134" />
            <Arm d="M492 168Q522 156 535 134" />
          </g>
        )}
        <path d="M418 133Q394 163 402 189C374 212 409 229 432 211Q455 216 478 210C514 230 529 204 504 189Q515 162 491 134" />
        <path d="M408 77C358 5 423-13 441 65L464 64C482-16 542 8 496 76C551 105 526 158 454 154C375 157 355 101 408 77Z" />
        <path
          d="M421 70Q394 25 412 34Q421 39 428 68M476 66Q490 25 499 33Q507 39 484 69"
          fill="#ffb5c2"
          stroke="none"
        />
        {eyes[glad ? "happy" : mood]}
        {glad ? (
          <path
            d="M439 113q12 5 24 0q-1 17-12 17t-12-17Z"
            fill="#e8647f"
            strokeWidth="2.8"
          />
        ) : (
          <path
            fill="none"
            strokeWidth="2.8"
            d="M440 113q5 10 11 0q5 10 11 0"
          />
        )}
        <g fill="#ffa9b7" stroke="none">
          <ellipse cx="403" cy="121" rx="12" ry="7" />
          <ellipse cx="501" cy="121" rx="12" ry="7" />
        </g>
        <g transform="rotate(-7 450 176)" strokeWidth="2.8">
          <rect x="410" y="144" width="84" height="56" rx="6" fill="#fff1d8" />
          <path d="M412 147L452 178L492 147" fill="none" />
          <path
            fill="#ff7896"
            strokeWidth="1.8"
            d="M452 170C442 158 431 174 452 186C474 174 461 158 452 170Z"
          />
        </g>
        {!glad && (
          <path d="M398 186C374 160 405 149 414 169Q420 186 398 186ZM507 178C524 151 496 146 489 164Q484 182 507 178Z" />
        )}
      </g>
      {mood === "sleepy" && (
        <path
          className="zz"
          d="M528 62h13l-13 15h13M550 36h17l-17 19h17"
          fill="none"
          stroke="#a8657a"
          strokeWidth="3.4"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {mood === "party" && <Confetti />}
    </g>
  );
}
const Confetti = () => (
  <g className="confetti">
    {[
      [352, 60, "#ff7899"],
      [372, 24, "#f5aa35"],
      [345, 106, "#8552cb"],
      [391, -2, "#3b9b76"],
      [548, 26, "#ff7899"],
      [566, 66, "#8552cb"],
      [559, 108, "#f5aa35"],
      [527, 2, "#3b9b76"],
      [455, 12, "#f5aa35"],
    ].map(([x, y, fill], i) => (
      <rect
        key={i}
        x={x}
        y={y}
        width="11"
        height="6"
        rx="2"
        fill={fill}
        transform={`rotate(${i * 47} ${x} ${y})`}
      />
    ))}
  </g>
);

// Places in the meadow, in the order they are filled: x, y, tilt and size
const places = [
  [305, 191, -18, 1.2],
  [576, 209, -18, 1],
  [254, 205, 10, 1],
  [615, 184, -19, 1.4],
  [352, 212, 17, 0.8],
  [208, 214, -15, 0.7],
  [675, 166, 13, 1.7],
  [280, 214, 8, 0.7],
  [645, 208, 10, 0.9],
  [716, 209, 14, 0.8],
  [330, 208, 6, 0.9],
  [228, 196, -6, 0.8],
  [556, 216, -8, 0.6],
  [595, 216, 12, 0.7],
  [365, 194, 10, 0.8],
  [698, 190, -10, 1.1],
  [276, 190, -10, 0.9],
  [635, 176, 14, 0.9],
  [187, 212, 8, 0.8],
  [378, 216, -10, 0.6],
  [660, 214, -8, 0.7],
  [242, 218, -12, 0.6],
  [318, 218, -14, 0.6],
  [727, 186, 8, 0.9],
];
const colors = ["white", "#ff628a", "#ffcf4d"];

const Flower = () => (
  <g>
    <Stem />
    <g fill="currentColor">
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse
          key={a}
          cy="-8"
          rx="5"
          ry="8"
          transform={"rotate(" + a + ")"}
        />
      ))}
    </g>
    <circle r="5" fill="#ffbc48" />
  </g>
);
const Stem = () => (
  <path
    d="M0 0Q-6 15 1 42M0 29Q12 6 16 12Q20 18 0 29M-2 21Q-20 13 -15 8Q-10 5 -2 21"
    stroke="#799267"
    fill="#799267"
    strokeWidth="2"
  />
);
const Bud = () => (
  <g transform="translate(0 17) scale(.6)">
    <Stem />
    <path d="M0 4C-9-3-6-13 0-18C6-13 9-3 0 4Z" fill="#a9bd8f" />
  </g>
);

// One flower for each application that was sent, the oldest first.
// Buds show where the next ones will grow
export function Meadow({ mood, sent }) {
  const grown = [...sent]
    .sort((a, b) => a.day.localeCompare(b.day) || a.id - b.id)
    .slice(-places.length);
  return (
    <svg className="meadow" viewBox="0 0 740 236" aria-hidden="true">
      <defs>
        <path
          id="star"
          d="M0-12Q2 0 10 0Q2 1 0 12Q-2 1-10 0Q-2 0 0-12"
          fill="#f5aa35"
        />
        <path
          id="cloud"
          fill="#fffafa"
          d="M0 0Q0-14 19-13C21-41 58-40 61-18Q81-24 83-9Q96-11 100 0Z"
        />
      </defs>
      <use href="#cloud" transform="translate(170 84) scale(.7)" />
      <use href="#cloud" x="547" y="63" />
      <use href="#cloud" transform="translate(677 97) scale(.55)" />
      <path fill="#ffd1d9" d="M24 236Q204 110 384 171T740 117V236" />
      <path fill="#ffbfce" d="M280 236Q581 94 740 161V236" />
      <path
        fill="#ffa8be"
        d="M88 236Q256 165 411 204Q505 225 607 195Q713 163 740 177V236"
      />
      <Bunny mood={mood} />
      <path
        fill="#ff7899"
        d="M352 82C314 72 329 45 345 61C353 39 374 54 352 82"
      />
      <use href="#star" x="309" y="121" />
      <use href="#star" x="557" y="101" />
      <use href="#star" transform="translate(269 47) scale(.7)" />
      <use href="#star" transform="translate(583 126) scale(.55)" />
      {places
        .slice(0, Math.max(8, grown.length + 2))
        .map(([x, y, tilt, size], i) => (
          <g
            key={i}
            transform={`translate(${x} ${y}) rotate(${tilt}) scale(${size})`}
          >
            {grown[i] ? (
              <g
                className="flower"
                color={colors[reached(grown[i])]}
                style={{ animationDelay: i * 50 + "ms" }}
              >
                <Flower />
              </g>
            ) : (
              <Bud />
            )}
          </g>
        ))}
      <path
        d="M142 223l7-6m-19 2-2-5m399 11 3-6m8 7 5-4m157-52 4-7m-421 49-1-6"
        stroke="#fff8d9"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}

// Jumps up for a moment when there is good news
export const Cheer = () => (
  <svg className="cheer" viewBox="335 -16 245 246" aria-hidden="true">
    <Bunny mood="party" />
  </svg>
);
