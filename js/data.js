// The app's data: tasks and lists, how they are saved, and every way they can change.
// Nothing here draws on the screen. That is the job of views.js.

// ---------- 1. Fixed values ----------

const TASKS_KEY = "todo-app.tasks";
const LISTS_KEY = "todo-app.lists";
const SORT_KEY = "todo-app.sort";

const PRIORITY_ORDER = { high: 1, medium: 2, low: 3 };
const REPEATS = ["daily", "weekdays", "weekly", "monthly"];
const SORTS = ["added", "priority", "due"];
const LIST_COLORS = ["green", "teal", "blue", "violet", "pink", "red", "orange", "yellow"];

const STARTER_LISTS = [
  { id: "personal", name: "Personal", color: "green" },
  { id: "work", name: "Work", color: "blue" },
  { id: "study", name: "Study", color: "violet" },
  { id: "health", name: "Health", color: "red" },
  { id: "shopping", name: "Shopping", color: "orange" },
];

// ---------- 2. Dates ----------
// Dates are kept as text, such as "2026-12-20". In this format they also sort correctly.

function toDateText(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

// "T00:00" means midnight here. Without it, some time zones show the day before.
function toDate(dateText) {
  return new Date(`${dateText}T00:00`);
}

function getToday() {
  return toDateText(new Date());
}

function addDays(dateText, days) {
  const date = toDate(dateText);
  date.setDate(date.getDate() + days);
  return toDateText(date);
}

// Keeps the day when it can: one month after 31 January is 28 (or 29) February.
function addMonths(dateText, months) {
  const date = toDate(dateText);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return toDateText(date);
}

function isDateText(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(toDate(value).getTime())
  );
}

// The next date for a repeating task. It is always after today, so a late task
// does not come back already overdue.
function getNextDate(dateText, repeat) {
  const today = getToday();
  let next = dateText;
  let count = 0;

  do {
    count += 1;
    if (repeat === "weekly") next = addDays(dateText, count * 7);
    else if (repeat === "monthly") next = addMonths(dateText, count);
    else next = addDays(next < today ? today : next, 1);
  } while (next <= today || (repeat === "weekdays" && [0, 6].includes(toDate(next).getDay())));

  return next;
}

// ---------- 3. Loading and saving ----------

function readStorage(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (error) {
    // Damaged data must not stop the app from opening.
    console.error(`Could not load ${key}:`, error);
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    // Saving can fail if storage is full or blocked by the browser.
    console.error(`Could not save ${key}:`, error);
    return false;
  }
}

// Turns saved data into a complete task, or null if it is not a task at all.
// Tasks from older versions have no notes, steps or list, so those get empty values.
function cleanTask(saved) {
  if (saved === null || typeof saved !== "object") return null;
  if (typeof saved.id !== "string" || typeof saved.text !== "string") return null;

  const steps = Array.isArray(saved.steps) ? saved.steps : [];
  return {
    id: saved.id,
    text: saved.text,
    completed: saved.completed === true,
    completedAt: typeof saved.completedAt === "number" ? saved.completedAt : 0,
    createdAt: typeof saved.createdAt === "number" ? saved.createdAt : 0,
    dueDate: isDateText(saved.dueDate) ? saved.dueDate : "",
    priority: Object.hasOwn(PRIORITY_ORDER, saved.priority) ? saved.priority : "",
    repeat: REPEATS.includes(saved.repeat) ? saved.repeat : "",
    listId: typeof saved.listId === "string" ? saved.listId : "",
    notes: typeof saved.notes === "string" ? saved.notes : "",
    tags: cleanTags(saved.tags),
    doing: saved.doing === true && saved.completed !== true, // "In progress" on the board
    sample: saved.sample === true, // one of the example tasks
    steps: steps
      .filter((step) => step !== null && typeof step === "object" && typeof step.text === "string")
      .map((step) => ({ text: step.text, done: step.done === true })),
  };
}

// Tags are short and simple, so "@Home office" and "home-office" are the same tag.
function cleanTags(saved) {
  if (!Array.isArray(saved)) return [];
  const tags = saved
    .filter((tag) => typeof tag === "string")
    .map((tag) =>
      tag
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "-")
        .replace(/[^\p{L}\p{M}\p{N}_-]/gu, "")
        .slice(0, 24)
    )
    .filter(Boolean);
  return [...new Set(tags)].slice(0, 10);
}

function cleanList(saved) {
  if (saved === null || typeof saved !== "object") return null;
  if (typeof saved.id !== "string" || typeof saved.name !== "string") return null;

  return {
    id: saved.id,
    name: saved.name.slice(0, 40),
    color: LIST_COLORS.includes(saved.color) ? saved.color : "green",
  };
}

function cleanAll(saved, clean) {
  return Array.isArray(saved) ? saved.map(clean).filter((item) => item !== null) : [];
}

function loadTasks() {
  return cleanAll(readStorage(TASKS_KEY), cleanTask);
}

function loadLists() {
  const saved = readStorage(LISTS_KEY);
  return Array.isArray(saved) ? cleanAll(saved, cleanList) : STARTER_LISTS;
}

function loadSort() {
  const saved = readStorage(SORT_KEY);
  return SORTS.includes(saved) ? saved : "added";
}

// ---------- 4. State ----------

// The single source of truth: the screen is always drawn from these two arrays.
let tasks = loadTasks();
let lists = loadLists();

// Every change ends with this, so a change can never be shown but not saved.
function saveAndRender() {
  const tasksSaved = writeStorage(TASKS_KEY, tasks);
  const listsSaved = writeStorage(LISTS_KEY, lists);
  const habitsSaved = writeStorage(HABITS_KEY, habits);
  showSaveError(!tasksSaved || !listsSaved || !habitsSaved);
  render();
}

// ---------- 5. Asking questions about the data ----------

function findTask(id) {
  return tasks.find((task) => task.id === id);
}

function findList(id) {
  return lists.find((list) => list.id === id);
}

// Every tag on a pending task, with the most used first.
function getTags() {
  const counts = new Map();
  tasks.forEach((task) => {
    if (task.completed) return;
    task.tags.forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1));
  });
  return [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a) || a.localeCompare(b));
}

function isOverdue(task) {
  return !task.completed && task.dueDate !== "" && task.dueDate < getToday();
}

function isDoneToday(task) {
  return task.completed && toDateText(new Date(task.completedAt)) === getToday();
}

// Returns a sorted copy, so the order in "tasks" never changes.
function sortTasks(tasksToSort, sort) {
  const byPriority = (a, b) =>
    (PRIORITY_ORDER[a.priority] ?? 4) - (PRIORITY_ORDER[b.priority] ?? 4);
  // Tasks without a date get a date far in the future, so they come last.
  const byDate = (a, b) =>
    (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31");

  // "||" uses the second rule only when the first one is a tie (0).
  if (sort === "priority") return [...tasksToSort].sort((a, b) => byPriority(a, b) || byDate(a, b));
  if (sort === "due") return [...tasksToSort].sort((a, b) => byDate(a, b) || byPriority(a, b));
  return [...tasksToSort];
}

// ---------- 6. Changing tasks ----------

// The time plus a random number. crypto.randomUUID() would be shorter, but browsers
// remove it on plain http:// pages, such as when testing from a phone over Wi-Fi.
function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// "values" holds whatever is known, such as { text: "Buy milk", dueDate: "2026-12-20" }.
function addTask(values) {
  const task = cleanTask({ ...values, id: createId(), createdAt: Date.now() });
  tasks = [...tasks, task];
  saveAndRender();
  return task;
}

function updateTask(id, changes) {
  tasks = tasks.map((task) => (task.id === id ? { ...task, ...changes } : task));
  saveAndRender();
}

// Puts removed tasks back where they were. "removed" is a list of { task, index }.
function restoreTasks(removed) {
  const restored = [...tasks];
  removed.forEach(({ task, index }) => restored.splice(index, 0, task));
  tasks = restored;
  saveAndRender();
}

// The functions below return an "undo" function that reverses the change.

function removeTasks(shouldRemove) {
  const removed = tasks
    .map((task, index) => ({ task, index }))
    .filter(({ task }) => shouldRemove(task));

  tasks = tasks.filter((task) => !shouldRemove(task));
  saveAndRender();
  return () => restoreTasks(removed);
}

function completeTask(id) {
  const task = findTask(id);
  const repeats = task.repeat !== "" && task.dueDate !== "";
  // A repeating task is finished as usual, and a fresh copy is made for the next date.
  const nextTask = repeats && {
    ...task,
    id: createId(),
    createdAt: Date.now(),
    doing: false,
    dueDate: getNextDate(task.dueDate, task.repeat),
    steps: task.steps.map((step) => ({ ...step, done: false })),
  };

  if (nextTask) tasks = [...tasks, nextTask];
  updateTask(id, {
    completed: true,
    completedAt: Date.now(),
    doing: false,
    repeat: repeats ? "" : task.repeat,
  });

  return () => {
    if (nextTask) tasks = tasks.filter((other) => other.id !== nextTask.id);
    updateTask(id, { completed: false, completedAt: 0, doing: task.doing, repeat: task.repeat });
  };
}

function moveToToday(shouldMove) {
  const oldDates = new Map(tasks.filter(shouldMove).map((task) => [task.id, task.dueDate]));
  const setDates = (getDate) => {
    tasks = tasks.map((task) =>
      oldDates.has(task.id) ? { ...task, dueDate: getDate(task.id) } : task
    );
    saveAndRender();
  };

  setDates(() => getToday());
  return () => setDates((id) => oldDates.get(id));
}

function reopenTask(id) {
  updateTask(id, { completed: false, completedAt: 0 });
}

// ---------- 7. Changing lists ----------

function addList(values) {
  const list = { id: createId(), name: values.name, color: values.color };
  lists = [...lists, list];
  saveAndRender();
  return list;
}

function updateList(id, changes) {
  lists = lists.map((list) => (list.id === id ? { ...list, ...changes } : list));
  saveAndRender();
}

// Keeps the tasks and only removes them from the list.
function removeList(id) {
  const index = lists.findIndex((list) => list.id === id);
  const list = lists[index];
  const taskIds = tasks.filter((task) => task.listId === id).map((task) => task.id);

  lists = lists.filter((other) => other.id !== id);
  tasks = tasks.map((task) => (task.listId === id ? { ...task, listId: "" } : task));
  saveAndRender();

  return () => {
    const restored = [...lists];
    restored.splice(index, 0, list);
    lists = restored;
    tasks = tasks.map((task) => (taskIds.includes(task.id) ? { ...task, listId: id } : task));
    saveAndRender();
  };
}

// ---------- 8. Understanding quick add ----------

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const REPEAT_WORDS = { day: "daily", weekday: "weekdays", week: "weekly", month: "monthly" };

// Each rule looks only at the end of the text and returns the values it found,
// or null when the words mean nothing special.
const QUICK_RULES = [
  [/\s+today$/i, () => ({ dueDate: getToday() })],
  [/\s+tomorrow$/i, () => ({ dueDate: addDays(getToday(), 1) })],
  [/\s+next week$/i, () => ({ dueDate: addDays(getToday(), 7) })],
  [/\s+in (\d{1,3}) days?$/i, ([, days]) => ({ dueDate: addDays(getToday(), Number(days)) })],
  [
    /\s+(?:on )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/i,
    ([, name]) => {
      const today = getToday();
      const days = (WEEKDAYS.indexOf(name.toLowerCase()) - toDate(today).getDay() + 7) % 7;
      return { dueDate: addDays(today, days || 7) };
    },
  ],
  [/\s+every (day|weekday|week|month)$/i, ([, word]) => ({ repeat: REPEAT_WORDS[word.toLowerCase()] })],
  [/\s+!(high|medium|low)$/i, ([, priority]) => ({ priority: priority.toLowerCase() })],
  [/\s+@([\p{L}\p{M}\p{N}_-]+)$/u, ([, tag]) => ({ tags: [tag] })],
  [
    /\s+#(\S+)$/,
    ([, name]) => {
      const simplify = (text) => text.toLowerCase().replace(/\s+/g, "");
      const list = lists.find((other) => simplify(other.name) === simplify(name));
      return list ? { listId: list.id } : null;
    },
  ],
];

// "Pay rent tomorrow !high #personal" becomes
// { text: "Pay rent", dueDate: "2026-12-21", priority: "high", listId: "personal" }.
function readQuickAdd(input) {
  let text = input.trim();
  let values = {};
  let found = true;

  // Keep taking words off the end until no rule matches.
  while (found) {
    found = false;
    for (const [pattern, getValues] of QUICK_RULES) {
      const match = text.match(pattern);
      const newValues = match && match.index > 0 ? getValues(match) : null;
      if (newValues) {
        // A task can have many tags, but only one of everything else.
        const tags = [...(newValues.tags ?? []), ...(values.tags ?? [])];
        values = { ...newValues, ...values };
        if (tags.length > 0) values.tags = tags;
        text = text.slice(0, match.index);
        found = true;
        break;
      }
    }
  }
  return { ...values, text };
}

// ---------- 9. Backup ----------

function createBackup() {
  return JSON.stringify({ app: "todo-app", version: 1, lists, tasks, habits, focusLog }, null, 2);
}

// Adds what is missing and never replaces or deletes anything already here.
// Returns how many tasks were added, or null if the text is not a backup.
function restoreBackup(text) {
  let backup;
  try {
    backup = JSON.parse(text);
  } catch (error) {
    return null;
  }
  if (backup === null || typeof backup !== "object" || !Array.isArray(backup.tasks)) return null;

  const addMissing = (current, incoming) => {
    const ids = new Set(current.map((item) => item.id));
    const missing = incoming.filter((item) => {
      if (ids.has(item.id)) return false;
      ids.add(item.id);
      return true;
    });
    return [...current, ...missing];
  };

  const taskCount = tasks.length;
  lists = addMissing(lists, cleanAll(backup.lists, cleanList));
  tasks = addMissing(tasks, cleanAll(backup.tasks, cleanTask));
  restoreHabits(cleanAll(backup.habits, cleanHabit));
  restoreFocusLog(cleanFocusLog(backup.focusLog));
  saveAndRender();
  return tasks.length - taskCount;
}
