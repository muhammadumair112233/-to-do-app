// Habits: small things to repeat, ticked once per day.

const HABITS_KEY = "todo-app.habits";
const HABIT_IDEAS = ["Drink 8 glasses of water", "Read 10 pages", "Exercise", "Sleep before 11"];

let habits = loadHabits();

// ---------- 1. Data ----------

// "days" holds every day the habit was done, such as ["2026-12-19", "2026-12-20"].
function cleanHabit(saved) {
  if (saved === null || typeof saved !== "object") return null;
  if (typeof saved.id !== "string" || typeof saved.name !== "string") return null;

  const days = Array.isArray(saved.days) ? saved.days.filter(isDateText) : [];
  return {
    id: saved.id,
    name: saved.name.slice(0, 60),
    color: LIST_COLORS.includes(saved.color) ? saved.color : "green",
    days: [...new Set(days)],
    sample: saved.sample === true,
  };
}

function loadHabits() {
  return cleanAll(readStorage(HABITS_KEY), cleanHabit);
}

function findHabit(id) {
  return habits.find((habit) => habit.id === id);
}

function addHabit(name) {
  const color = LIST_COLORS[habits.length % LIST_COLORS.length];
  habits = [...habits, cleanHabit({ id: createId(), name, color })];
  saveAndRender();
}

function updateHabit(id, changes) {
  habits = habits.map((habit) => (habit.id === id ? { ...habit, ...changes } : habit));
  saveAndRender();
}

function toggleHabit(id, day) {
  const { days } = findHabit(id);
  updateHabit(id, {
    days: days.includes(day) ? days.filter((other) => other !== day) : [...days, day],
  });
}

// Returns an "undo" function, like the changes in data.js.
function removeHabit(id) {
  const index = habits.findIndex((habit) => habit.id === id);
  const habit = habits[index];
  habits = habits.filter((other) => other.id !== id);
  saveAndRender();

  return () => {
    const restored = [...habits];
    restored.splice(index, 0, habit);
    habits = restored;
    saveAndRender();
  };
}

// Adds habits from a backup. A habit that is already here only gets its missing days.
function restoreHabits(saved) {
  saved.forEach((habit) => {
    const current = findHabit(habit.id);
    if (current) current.days = [...new Set([...current.days, ...habit.days])];
    else habits = [...habits, habit];
  });
}

// ---------- 2. Drawing ----------

function describeStreak(habit) {
  const streak = getStreak(new Set(habit.days));
  if (streak === 0) return "Start today";
  return streak === 1 ? "1 day in a row" : `${streak} days in a row`;
}

// The round mark that shows whether a habit was done.
function habitMark() {
  return el("span", { className: "habit-mark" }, icon("check"));
}

function buildHabitDay(habit, day) {
  const isDone = habit.days.includes(day);
  const fullDate = formatDate(day, { weekday: "long", day: "numeric", month: "long" });
  return el(
    "button",
    {
      className: "habit__day",
      type: "button",
      "aria-pressed": String(isDone),
      "aria-label": `${habit.name}, ${fullDate}`,
      dataset: { action: "toggle-habit", id: habit.id, day, focus: `habit-${habit.id}-${day}` },
    },
    habitMark(),
    el("span", {}, day === getToday() ? "Today" : formatDate(day, { weekday: "short" }))
  );
}

function buildHabits() {
  if (habits.length === 0) {
    return [
      emptyState(
        "Build your first habit",
        "Type one above, or start with an idea.",
        el(
          "div",
          { className: "ideas" },
          ...HABIT_IDEAS.map((name) =>
            el("button", { className: "button", type: "button", dataset: { action: "add-habit", name } }, name)
          )
        )
      ),
    ];
  }

  const today = getToday();
  const days = Array.from({ length: 7 }, (_, index) => addDays(today, index - 6));
  const doneToday = habits.filter((habit) => habit.days.includes(today)).length;

  return [
    el(
      "div",
      { className: "today-progress" },
      el("p", {}, `${doneToday} of ${habits.length} done today`),
      progressBar(doneToday, habits.length, "Habits done today")
    ),
    el(
      "ul",
      { className: "habits", role: "list" },
      ...habits.map((habit) => {
        const weekCount = days.filter((day) => habit.days.includes(day)).length;
        return el(
          "li",
          { className: `habit color-${habit.color}` },
          el(
            "div",
            { className: "habit__header" },
            el("span", { className: "habit__name" }, habit.name),
            el("span", { className: "hint" }, `${describeStreak(habit)}, ${weekCount} of the last 7 days`)
          ),
          el(
            "button",
            {
              className: "icon-button habit__edit",
              type: "button",
              "aria-label": `Edit habit: ${habit.name}`,
              dataset: { action: "edit-habit", id: habit.id, focus: `edit-habit-${habit.id}` },
            },
            icon("edit")
          ),
          el("div", { className: "habit__days" }, ...days.map((day) => buildHabitDay(habit, day)))
        );
      })
    ),
  ];
}

// The short version on Home: today only.
function buildHabitsToday() {
  if (habits.length === 0) return null;
  const today = getToday();

  return el(
    "section",
    { className: "section" },
    el(
      "div",
      { className: "section__header" },
      el("h2", { className: "section__title" }, "Habits today"),
      el("a", { className: "section__link", href: "#habits" }, "See all")
    ),
    el(
      "ul",
      { className: "habits-today", role: "list" },
      ...habits.map((habit) =>
        el(
          "li",
          {},
          el(
            "button",
            {
              className: `habits-today__button color-${habit.color}`,
              type: "button",
              "aria-pressed": String(habit.days.includes(today)),
              dataset: { action: "toggle-habit", id: habit.id, day: today, focus: `habit-today-${habit.id}` },
            },
            habitMark(),
            habit.name
          )
        )
      )
    )
  );
}
