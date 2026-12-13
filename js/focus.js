// The focus timer: work for 25 minutes, then take a short break.

const FOCUS_KEY = "todo-app.focus";
const FOCUS_MODES = {
  focus: { name: "Focus", minutes: 25 },
  short: { name: "Short break", minutes: 5 },
  long: { name: "Long break", minutes: 15 },
};

// Minutes of finished focus time for each day, such as { "2026-12-20": 50 }.
let focusLog = loadFocusLog();

const timer = {
  mode: "focus",
  secondsLeft: FOCUS_MODES.focus.minutes * 60,
  endsAt: 0, // 0 means the timer is not running
  interval: null,
  taskId: "",
  sound: null,
};

function cleanFocusLog(saved) {
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};

  return Object.fromEntries(
    Object.entries(saved).filter(([day, minutes]) => isDateText(day) && Number.isFinite(minutes) && minutes > 0)
  );
}

function loadFocusLog() {
  return cleanFocusLog(readStorage(FOCUS_KEY));
}

// Adds minutes from a backup. For a day that is in both, the higher number stays.
function restoreFocusLog(saved) {
  Object.entries(saved).forEach(([day, minutes]) => {
    focusLog = { ...focusLog, [day]: Math.max(focusLog[day] ?? 0, minutes) };
  });
  writeStorage(FOCUS_KEY, focusLog);
}

function formatTime(seconds) {
  const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

function isTimerRunning() {
  return timer.endsAt !== 0;
}

function startTimer() {
  // Store the end time instead of counting down, because browsers slow down
  // counting in tabs that are not visible.
  timer.endsAt = Date.now() + timer.secondsLeft * 1000;
  timer.interval = setInterval(updateTimer, 250);
  // Browsers allow sound only after a click, so it is prepared here.
  timer.sound ??= window.AudioContext ? new AudioContext() : null;
  render();
}

function pauseTimer() {
  clearInterval(timer.interval);
  timer.endsAt = 0;
  render();
}

function setTimerMode(mode) {
  timer.mode = mode;
  timer.secondsLeft = FOCUS_MODES[mode].minutes * 60;
  pauseTimer();
}

function updateTimer() {
  const secondsLeft = Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000));
  if (secondsLeft === timer.secondsLeft) return;

  timer.secondsLeft = secondsLeft;
  if (secondsLeft === 0) finishTimer();
  else showTimer();
}

function finishTimer() {
  const finished = timer.mode;

  if (finished === "focus") {
    const today = getToday();
    focusLog = { ...focusLog, [today]: (focusLog[today] ?? 0) + FOCUS_MODES.focus.minutes };
    writeStorage(FOCUS_KEY, focusLog);
  }
  playSound();
  setTimerMode(finished === "focus" ? "short" : "focus");
  showToast(finished === "focus" ? "Focus time finished. Take a break." : "Break finished. Ready to focus?");
}

function playSound() {
  if (!timer.sound) return;

  [0, 0.25].forEach((delay) => {
    const start = timer.sound.currentTime + delay;
    const tone = timer.sound.createOscillator();
    const volume = timer.sound.createGain();
    tone.frequency.value = 660;
    volume.gain.setValueAtTime(0.15, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
    tone.connect(volume).connect(timer.sound.destination);
    tone.start(start);
    tone.stop(start + 0.2);
  });
}

// Updates only the numbers, which is lighter than redrawing the page every second.
function showTimer() {
  const time = formatTime(timer.secondsLeft);
  const total = FOCUS_MODES[timer.mode].minutes * 60;

  const clock = document.querySelector("#timer");
  if (clock) {
    clock.style.setProperty("--progress", `${(1 - timer.secondsLeft / total) * 100}%`);
    document.querySelector("#timer-time").textContent = time;
  }
  const menuTime = document.querySelector("#menu-timer");
  if (menuTime) menuTime.textContent = isTimerRunning() ? time : "";
}

function buildFocus() {
  const pending = sortTasks(tasks.filter((task) => !task.completed), "due");
  const task = pending.find((other) => other.id === timer.taskId);
  const minutesToday = focusLog[getToday()] ?? 0;

  const taskSelect = el(
    "select",
    { className: "control", id: "focus-task", dataset: { focus: "focus-task" } },
    new Option("No task chosen", ""),
    ...pending.map((other) => new Option(other.text, other.id))
  );
  taskSelect.value = task ? task.id : "";

  return [
    el(
      "div",
      { className: "focus" },
      el(
        "div",
        { className: "segments", role: "group", "aria-label": "Timer type" },
        ...Object.entries(FOCUS_MODES).map(([mode, { name }]) =>
          el(
            "button",
            {
              className: "segments__button",
              type: "button",
              "aria-pressed": String(mode === timer.mode),
              dataset: { action: "timer-mode", mode, focus: `timer-${mode}` },
            },
            name
          )
        )
      ),
      el(
        "div",
        { className: "timer", id: "timer", role: "timer" },
        el("span", { className: "timer__time", id: "timer-time" }),
        el("span", { className: "timer__label" }, FOCUS_MODES[timer.mode].name)
      ),
      el(
        "div",
        { className: "focus__actions" },
        el(
          "button",
          {
            className: "button button--primary",
            type: "button",
            dataset: { action: "timer-toggle", focus: "timer-toggle" },
          },
          isTimerRunning() ? "Pause" : "Start"
        ),
        el(
          "button",
          {
            className: "button",
            type: "button",
            dataset: { action: "timer-reset", focus: "timer-reset" },
          },
          "Reset"
        )
      ),
      el("label", { className: "field focus__task" }, "Working on", taskSelect),
      task &&
        el(
          "button",
          {
            className: "button button--quiet",
            type: "button",
            dataset: { action: "timer-done", id: task.id },
          },
          "Mark this task done"
        ),
      el(
        "p",
        { className: "hint" },
        minutesToday === 0
          ? "Finish a focus session and your minutes will be counted here."
          : `${minutesToday} minutes focused today.`
      )
    ),
  ];
}
