// Draws the screen from the data. render() at the bottom redraws everything.

// ---------- 1. What the user is looking at ----------

let searchText = "";
let currentFilter = "all"; // "all", "pending" or "completed"
let currentSort = loadSort();

const viewTitle = document.querySelector("#view-title");
const viewSubtitle = document.querySelector("#view-subtitle");
const view = document.querySelector("#view");
const menu = document.querySelector("#menu");
const menuFooter = document.querySelector("#menu-footer");
const toolbar = document.querySelector("#toolbar");
const filters = document.querySelector("#filters");
const sortSelect = document.querySelector("#sort-select");
const quickAdd = document.querySelector("#quick-add");
const quickAddInput = document.querySelector("#quick-add-input");
const quickAddPreview = document.querySelector("#quick-add-preview");
const editListButton = document.querySelector("#edit-list-button");
const saveError = document.querySelector("#save-error");

const PAGES = {
  home: { title: "Home", icon: "home", build: buildHome },
  today: { title: "Today", icon: "today", build: buildToday },
  upcoming: { title: "Upcoming", icon: "upcoming", build: buildUpcoming },
  calendar: { title: "Calendar", icon: "calendar", build: buildCalendar },
  board: { title: "Board", icon: "board", build: buildBoard },
  important: { title: "Important", icon: "flag", build: buildImportant },
  all: { title: "All tasks", icon: "all", build: buildAll },
  habits: { title: "Habits", icon: "habits", build: buildHabits },
  focus: { title: "Focus", icon: "focus", build: buildFocus },
  progress: { title: "Progress", icon: "progress", build: buildProgress },
  settings: { title: "Settings", icon: "settings", build: buildSettings },
  // These two have no title here, because it is the name of the list or tag.
  list: { build: buildAll },
  tag: { build: buildAll },
};

// The address decides the page: "#today", "#calendar/2026-12-20" or "#list/work".
function getRoute() {
  let address = "";
  try {
    address = decodeURIComponent(location.hash.slice(1));
  } catch (error) {
    // A damaged address opens Home.
  }

  const slash = address.indexOf("/");
  const page = slash === -1 ? address : address.slice(0, slash);
  const detail = slash === -1 ? "" : address.slice(slash + 1);

  if (!Object.hasOwn(PAGES, page)) return { page: "home", detail: "" };
  if (page === "list" && !findList(detail)) return { page: "all", detail: "" };
  if (page === "tag" && !tasks.some((task) => task.tags.includes(detail))) return { page: "all", detail: "" };
  if (page === "board") return { page, detail: findList(detail) ? detail : "" };
  if (page === "calendar") {
    return { page, detail: isDateText(detail) ? toDateText(toDate(detail)) : getToday() };
  }
  return { page, detail };
}

// A task added on a page should appear on that page.
function getNewTaskValues() {
  const { page, detail } = getRoute();
  if (page === "today") return { dueDate: getToday() };
  if (page === "upcoming") return { dueDate: addDays(getToday(), 1) };
  if (page === "calendar") return { dueDate: detail };
  if (page === "important") return { priority: "high" };
  if (page === "list" || page === "board") return { listId: detail };
  if (page === "tag") return { tags: [detail] };
  return {};
}

// ---------- 2. Small building blocks ----------

// Creates an element: el("p", { className: "hint" }, "Hello").
// Text is always added as plain text, so typed text can never run as code.
function el(tag, properties = {}, ...children) {
  const element = document.createElement(tag);

  Object.entries(properties).forEach(([name, value]) => {
    if (value === undefined || value === null) return;
    if (name === "dataset") Object.assign(element.dataset, value);
    else if (name in element) element[name] = value;
    else element.setAttribute(name, value);
  });

  // Skips missing children, so "condition && el(...)" can be used anywhere.
  element.append(...children.filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

// Draws one of the icons from the top of index.html.
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", `#icon-${name}`);
  svg.append(use);
  return svg;
}

function dot(color) {
  return el("span", { className: `dot color-${color}` });
}

// Making a date formatter is slow, so each kind is made once and then reused.
const dateFormatters = new Map();

function formatDate(dateText, options) {
  const key = JSON.stringify(options);
  if (!dateFormatters.has(key)) {
    dateFormatters.set(key, new Intl.DateTimeFormat(undefined, options));
  }
  return dateFormatters.get(key).format(toDate(dateText));
}

function describeDate(dateText) {
  const today = getToday();
  if (dateText === today) return "Today";
  if (dateText === addDays(today, 1)) return "Tomorrow";
  if (dateText === addDays(today, -1)) return "Yesterday";

  const sameYear = dateText.slice(0, 4) === today.slice(0, 4);
  return formatDate(dateText, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: sameYear ? undefined : "numeric",
  });
}

function countTasks(count) {
  return count === 1 ? "1 task" : `${count} tasks`;
}

function emptyState(title, text, button = null) {
  return el(
    "div",
    { className: "empty" },
    el("p", { className: "empty__title" }, title),
    el("p", {}, text),
    button
  );
}

function actionButton(text, action, className = "button") {
  return el("button", { className, type: "button", dataset: { action, focus: action } }, text);
}

function progressBar(done, total, label) {
  const bar = el("progress", { className: "progress", "aria-label": label });
  bar.max = total || 1; // the maximum must be more than 0
  bar.value = done;
  return bar;
}

// ---------- 3. Tasks ----------

// The board already shows which tasks are in progress, so it leaves that out.
function buildTaskInfo(task, showList, showDoing = true) {
  const list = showList ? findList(task.listId) : null;
  const doneSteps = task.steps.filter((step) => step.done).length;
  const info = [];

  if (task.dueDate) {
    const late = isOverdue(task);
    const isToday = !task.completed && task.dueDate === getToday();
    const style = late ? " info--late" : isToday ? " info--today" : "";
    const text = late ? `Overdue: ${describeDate(task.dueDate)}` : describeDate(task.dueDate);
    info.push(el("span", { className: `info${style}` }, icon("calendar"), text));
  }
  if (task.priority) {
    const name = task.priority[0].toUpperCase() + task.priority.slice(1);
    info.push(el("span", { className: `info info--${task.priority}` }, icon("flag"), name));
  }
  if (list) info.push(el("span", { className: "info" }, dot(list.color), list.name));
  if (task.steps.length > 0) {
    info.push(
      el("span", { className: "info" }, icon("steps"), `${doneSteps} of ${task.steps.length} steps`)
    );
  }
  if (task.doing && showDoing) info.push(el("span", { className: "info info--today" }, icon("board"), "In progress"));
  task.tags.forEach((tag) => info.push(el("span", { className: "info" }, `@${tag}`)));
  if (task.repeat) info.push(el("span", { className: "info" }, icon("repeat"), "Repeats"));
  if (task.notes) info.push(el("span", { className: "info" }, icon("notes"), "Notes"));

  return info.length > 0 ? el("span", { className: "task__info" }, ...info) : null;
}

// data-focus names a control, so render() can return keyboard focus to it.
function buildTask(task, showList = true) {
  return el(
    "li",
    { className: task.completed ? "task task--done" : "task", dataset: { id: task.id } },
    el("input", {
      className: `check check--${task.priority || "none"}`,
      type: "checkbox",
      checked: task.completed,
      "aria-label": `Completed: ${task.text}`,
      dataset: { toggle: task.id, focus: `toggle-${task.id}` },
    }),
    el(
      "button",
      {
        className: "task__open",
        type: "button",
        title: "Edit task",
        dataset: { action: "edit-task", id: task.id, focus: `open-${task.id}` },
      },
      el("span", { className: "task__text" }, task.text),
      buildTaskInfo(task, showList)
    ),
    el(
      "button",
      {
        className: "icon-button task__edit",
        type: "button",
        "aria-label": `Edit: ${task.text}`,
        dataset: { action: "edit-task", id: task.id, focus: `edit-${task.id}` },
      },
      icon("edit")
    ),
    el(
      "button",
      {
        className: "icon-button icon-button--danger",
        type: "button",
        "aria-label": `Delete: ${task.text}`,
        dataset: { action: "delete-task", id: task.id },
      },
      icon("trash")
    )
  );
}

function buildTaskList(sectionTasks, showList) {
  return el(
    "ul",
    { className: "task-list", role: "list" },
    ...sectionTasks.map((task) => buildTask(task, showList))
  );
}

// A heading with its tasks. Returns null when there are no tasks, so it is left out.
function buildSection(
  title,
  sectionTasks,
  { showList = true, link = null, button = null, style = "" } = {}
) {
  if (sectionTasks.length === 0) return null;

  return el(
    "section",
    { className: "section" },
    el(
      "div",
      { className: "section__header" },
      el("h2", { className: `section__title ${style}` }, title),
      el("span", { className: "section__count" }, String(sectionTasks.length)),
      link && el("a", { className: "section__link", href: link }, "See all"),
      button
    ),
    buildTaskList(sectionTasks, showList)
  );
}

// ---------- 4. Pages. Each one returns the elements to show. ----------

function buildOverdue(overdue) {
  return buildSection("Overdue", sortTasks(overdue, "due"), {
    style: "section__title--late",
    button: actionButton("Move all to today", "move-overdue", "button button--quiet section__button"),
  });
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 18) return "Good afternoon";
  return "Good evening";
}

function buildTodayProgress(pendingToday) {
  const done = tasks.filter(isDoneToday).length;
  const total = done + pendingToday;
  const text =
    total === 0
      ? "Nothing planned for today."
      : done === total
        ? `All ${countTasks(total)} for today done.`
        : `${done} of ${countTasks(total)} done today`;

  return el(
    "div",
    { className: "today-progress" },
    el("p", {}, text),
    progressBar(done, total, "Progress today")
  );
}

function buildWeek() {
  const days = Array.from({ length: 7 }, (_, index) => addDays(getToday(), index));

  return el(
    "nav",
    { className: "week", "aria-label": "Next 7 days" },
    ...days.map((day, index) => {
      const count = tasks.filter((task) => !task.completed && task.dueDate === day).length;
      const fullDate = formatDate(day, { weekday: "long", day: "numeric", month: "long" });
      return el(
        "a",
        {
          className: index === 0 ? "week__day week__day--today" : "week__day",
          href: `#calendar/${day}`,
          "aria-label": `${fullDate}, ${countTasks(count)}`,
        },
        el("span", { className: "week__name" }, formatDate(day, { weekday: "short" })),
        el("span", { className: "week__number" }, String(toDate(day).getDate())),
        el(
          "span",
          { className: count > 0 ? "week__count" : "week__count week__count--none" },
          count > 0 ? String(count) : "Free",
          // Phones have room for the number only.
          count > 0 && el("span", { className: "week__unit" }, count === 1 ? " task" : " tasks")
        )
      );
    })
  );
}

function buildListProgress() {
  return el(
    "section",
    { className: "section" },
    el(
      "div",
      { className: "section__header" },
      el("h2", { className: "section__title" }, "Your lists")
    ),
    lists.length === 0
      ? el("p", { className: "hint" }, "No lists yet. Use New list in the menu to make one.")
      : el(
          "ul",
          { className: "list-progress", role: "list" },
          ...lists.map((list) => {
            const listTasks = tasks.filter((task) => task.listId === list.id);
            const done = listTasks.filter((task) => task.completed).length;
            return el(
              "li",
              {},
              el(
                "a",
                {
                  className: `list-progress__link color-${list.color}`,
                  href: `#list/${encodeURIComponent(list.id)}`,
                },
                el("span", { className: "list-progress__name" }, dot(list.color), list.name),
                el(
                  "span",
                  { className: "list-progress__count" },
                  listTasks.length === 0 ? "Empty" : `${done} of ${listTasks.length} done`
                ),
                progressBar(done, listTasks.length, `${list.name} progress`)
              )
            );
          })
        )
  );
}

function buildHome() {
  const today = getToday();
  const pending = tasks.filter((task) => !task.completed);
  const overdue = pending.filter(isOverdue);
  const dueToday = sortTasks(pending.filter((task) => task.dueDate === today), "priority");
  const upcoming = sortTasks(pending.filter((task) => task.dueDate > today), "due");
  const noDate = pending.filter((task) => task.dueDate === "").reverse(); // newest first

  let message = null;
  if (tasks.length === 0) {
    message = emptyState(
      "Your list is empty",
      "Type your first task above and press Enter, or look around with some examples.",
      actionButton("Add samples", "add-samples")
    );
  } else if (pending.length === 0) {
    message = emptyState("Everything is done", "Enjoy the break, or add your next task above.");
  }

  return [
    hasSamples() &&
      el(
        "div",
        { className: "notice" },
        el("p", {}, "These include samples, to show what the app can do."),
        actionButton("Remove samples", "remove-samples", "button button--quiet")
      ),
    buildTodayProgress(overdue.length + dueToday.length),
    buildWeek(),
    el(
      "div",
      { className: "home" },
      el(
        "div",
        { className: "home__tasks" },
        message,
        buildOverdue(overdue),
        buildSection("Today", dueToday),
        buildSection("Coming up", upcoming.slice(0, 5), { link: "#upcoming" }),
        buildSection("No due date", noDate.slice(0, 5), { link: "#all" })
      ),
      el("div", {}, buildHabitsToday(), buildListProgress())
    ),
  ];
}

function buildToday() {
  const overdue = tasks.filter(isOverdue);
  const dueToday = tasks.filter((task) => !task.completed && task.dueDate === getToday());
  const done = tasks.filter(isDoneToday);

  return [
    overdue.length + dueToday.length === 0 &&
      emptyState(
        done.length > 0 ? "You are done for today" : "Nothing due today",
        "Tasks you add here are due today."
      ),
    buildOverdue(overdue),
    buildSection("Due today", sortTasks(dueToday, "priority")),
    buildSection("Completed today", done),
  ];
}

function buildUpcoming() {
  const today = getToday();
  const upcoming = sortTasks(
    tasks.filter((task) => !task.completed && task.dueDate > today),
    "due"
  );
  const days = [...new Set(upcoming.map((task) => task.dueDate))];

  if (days.length === 0) {
    return [emptyState("Nothing coming up", "Tasks you add here are due tomorrow.")];
  }
  return days.map((day) =>
    buildSection(describeDate(day), upcoming.filter((task) => task.dueDate === day))
  );
}

function buildCalendarDay(day, selected, dayTasks) {
  const pending = dayTasks.filter((task) => !task.completed);
  const classes = ["calendar__day"];
  if (day.slice(0, 7) !== selected.slice(0, 7)) classes.push("calendar__day--outside");
  if (day === getToday()) classes.push("calendar__day--today");

  const fullDate = formatDate(day, { weekday: "long", day: "numeric", month: "long" });
  return el(
    "button",
    {
      className: classes.join(" "),
      type: "button",
      "aria-pressed": String(day === selected),
      "aria-label": `${fullDate}, ${countTasks(pending.length)} to do`,
      dataset: { action: "pick-day", day, focus: `day-${day}` },
    },
    el("span", { className: "calendar__number" }, String(toDate(day).getDate())),
    // Names on wide screens, and only the number of tasks on phones.
    ...pending
      .slice(0, 2)
      .map((task) => el("span", { className: "calendar__task" }, task.text)),
    pending.length > 2 &&
      el("span", { className: "calendar__more" }, `${pending.length - 2} more`),
    pending.length > 0 && el("span", { className: "calendar__count" }, String(pending.length))
  );
}

function buildCalendar({ detail: selected }) {
  const firstOfMonth = `${selected.slice(0, 8)}01`;
  const daysBefore = (toDate(firstOfMonth).getDay() + 6) % 7; // weeks start on Monday
  const start = addDays(firstOfMonth, -daysBefore);
  const daysInMonth = Number(addDays(addMonths(firstOfMonth, 1), -1).slice(8));
  const cellCount = Math.ceil((daysBefore + daysInMonth) / 7) * 7;
  const days = Array.from({ length: cellCount }, (_, index) => addDays(start, index));

  const tasksByDay = new Map();
  tasks.forEach((task) => {
    if (!tasksByDay.has(task.dueDate)) tasksByDay.set(task.dueDate, []);
    tasksByDay.get(task.dueDate).push(task);
  });
  const selectedTasks = tasksByDay.get(selected) ?? [];

  const monthButton = (months, name, iconName) =>
    el(
      "button",
      {
        className: "icon-button",
        type: "button",
        "aria-label": name,
        dataset: { action: "pick-day", day: addMonths(firstOfMonth, months), focus: name },
      },
      icon(iconName)
    );

  return [
    el(
      "div",
      { className: "calendar" },
      el(
        "div",
        { className: "calendar__header" },
        el(
          "h2",
          { className: "calendar__title" },
          formatDate(selected, { month: "long", year: "numeric" })
        ),
        el(
          "button",
          {
            className: "button button--quiet",
            type: "button",
            dataset: { action: "pick-day", day: getToday(), focus: "calendar-today" },
          },
          "Today"
        ),
        monthButton(-1, "Previous month", "left"),
        monthButton(1, "Next month", "right")
      ),
      el(
        "div",
        { className: "calendar__grid" },
        ...days
          .slice(0, 7)
          .map((day) =>
            el(
              "span",
              { className: "calendar__weekday", "aria-hidden": "true" },
              formatDate(day, { weekday: "short" })
            )
          ),
        ...days.map((day) => buildCalendarDay(day, selected, tasksByDay.get(day) ?? []))
      )
    ),
    selectedTasks.length === 0
      ? emptyState(describeDate(selected), "No tasks on this day. Add one above.")
      : buildSection(describeDate(selected), [
          ...selectedTasks.filter((task) => !task.completed),
          ...selectedTasks.filter((task) => task.completed),
        ]),
  ];
}

function buildImportant() {
  const important = tasks.filter((task) => !task.completed && task.priority === "high");
  if (important.length === 0) {
    return [emptyState("No important tasks", "Tasks you add here get high priority.")];
  }
  return [buildTaskList(sortTasks(important, "due"))];
}

// Used for "All tasks", and for each list and tag.
function buildAll({ page, detail }) {
  const showList = page !== "list";
  const pageTasks = tasks.filter((task) => {
    if (page === "list") return task.listId === detail;
    if (page === "tag") return task.tags.includes(detail);
    return true;
  });
  const sorted = sortTasks(pageTasks, currentSort);
  const pending = sorted.filter((task) => !task.completed);
  const completed = sorted.filter((task) => task.completed);

  if (pageTasks.length === 0) {
    return [emptyState("No tasks yet", "Type one above and press Enter.")];
  }

  const content = [
    el(
      "div",
      { className: "today-progress" },
      el("p", {}, `${completed.length} of ${pageTasks.length} completed`),
      progressBar(completed.length, pageTasks.length, "Progress")
    ),
  ];
  if (currentFilter !== "completed") {
    content.push(
      pending.length > 0
        ? buildTaskList(pending, showList)
        : emptyState("No pending tasks", "Everything here is done.")
    );
  }
  if (currentFilter === "all") {
    content.push(buildSection("Completed", completed, { showList }));
  }
  if (currentFilter === "completed") {
    content.push(
      completed.length > 0
        ? buildTaskList(completed, showList)
        : emptyState("No completed tasks yet", "Tick a task and it will appear here.")
    );
  }
  return content;
}

function buildSearch() {
  const text = searchText.trim().toLowerCase();
  const found = tasks.filter((task) =>
    [task.text, task.notes, ...task.tags.map((tag) => `@${tag}`), ...task.steps.map((step) => step.text)].some((part) =>
      part.toLowerCase().includes(text)
    )
  );
  if (found.length === 0) {
    return [emptyState("No matches", "Try a shorter word, or check the spelling.")];
  }
  return [
    buildSection("To do", found.filter((task) => !task.completed)),
    buildSection("Completed", found.filter((task) => task.completed)),
  ];
}

// How many days in a row have at least one finished task. Today may still be empty.
function getStreak(countByDay) {
  let day = getToday();
  let streak = 0;
  if (!countByDay.has(day)) day = addDays(day, -1);

  while (countByDay.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

function buildChart(countByDay) {
  const today = getToday();
  const days = Array.from({ length: 14 }, (_, index) => {
    const day = addDays(today, index - 13);
    return { day, count: countByDay.get(day) ?? 0 };
  });
  const highest = Math.max(...days.map(({ count }) => count));
  const top = Math.max(4, highest + (highest % 2)); // an even number, so the middle is whole
  const total = days.reduce((sum, { count }) => sum + count, 0);
  const longDate = (day) => formatDate(day, { weekday: "long", day: "numeric", month: "long" });

  const columns = days.map(({ day, count }, index) => {
    const bar = el("span", { className: "chart__bar" });
    bar.style.height = `${(count / top) * 100}%`;
    // Labels near the sides open inwards, so they stay on the screen.
    const side = index < 4 ? " chart__tip--left" : index > 9 ? " chart__tip--right" : "";
    return el(
      "div",
      { className: "chart__column" },
      el("div", { className: "chart__plot" }, bar),
      el(
        "span",
        { className: day === today ? "chart__day chart__day--today" : "chart__day" },
        String(toDate(day).getDate())
      ),
      el(
        "span",
        { className: `chart__tip${side}` },
        el("strong", {}, countTasks(count)),
        longDate(day)
      )
    );
  });

  return el(
    "section",
    { className: "panel" },
    el("h2", { className: "panel__title" }, "Completed tasks, last 14 days"),
    el(
      "div",
      {
        className: "chart",
        role: "img",
        "aria-label": `Column chart. ${countTasks(total)} completed in 14 days, at most ${highest} in one day. The table below has every number.`,
      },
      el(
        "div",
        { className: "chart__scale" },
        ...[top, top / 2, 0].map((value) => el("span", {}, String(value)))
      ),
      el("div", { className: "chart__columns" }, ...columns)
    ),
    el(
      "details",
      { className: "chart__table" },
      el("summary", {}, "Show as a table"),
      el(
        "table",
        {},
        el("thead", {}, el("tr", {}, el("th", { scope: "col" }, "Day"), el("th", { scope: "col" }, "Completed"))),
        el(
          "tbody",
          {},
          ...[...days]
            .reverse()
            .map(({ day, count }) => el("tr", {}, el("td", {}, longDate(day)), el("td", {}, String(count))))
        )
      )
    )
  );
}

function buildProgress() {
  const completed = tasks.filter((task) => task.completed);
  const countByDay = new Map();
  completed.forEach((task) => {
    if (task.completedAt === 0) return; // finished in an older version, so the day is unknown
    const day = toDateText(new Date(task.completedAt));
    countByDay.set(day, (countByDay.get(day) ?? 0) + 1);
  });

  const lastDays = Array.from({ length: 7 }, (_, index) => addDays(getToday(), -index));
  const doneThisWeek = lastDays.reduce((sum, day) => sum + (countByDay.get(day) ?? 0), 0);
  const focusMinutes = lastDays.reduce((sum, day) => sum + (focusLog[day] ?? 0), 0);
  const streak = getStreak(countByDay);

  const numbers = [
    [String(doneThisWeek), "completed in 7 days"],
    [streak === 1 ? "1 day" : `${streak} days`, "in a row"],
    [String(completed.length), "completed in total"],
    [`${focusMinutes} min`, "focused in 7 days"],
  ];

  return [
    el(
      "ul",
      { className: "numbers", role: "list" },
      ...numbers.map(([value, label]) =>
        el(
          "li",
          { className: "numbers__item" },
          el("span", { className: "numbers__value" }, value),
          el("span", { className: "numbers__label" }, label)
        )
      )
    ),
    buildChart(countByDay),
    buildListProgress(),
  ];
}

function buildSettings() {
  const completedCount = tasks.filter((task) => task.completed).length;
  const themes = { system: "Same as device", light: "Light", dark: "Dark" };
  const shortcuts = {
    "Ctrl K": "Find any page, task or action",
    N: "New task",
    "/": "Search",
    Enter: "Add or save",
    Esc: "Close a window",
  };
  const quickWords = {
    "today, tomorrow, friday": "Due date",
    "next week, in 3 days": "Due date",
    "every day, every week": "Repeat",
    "!high, !medium, !low": "Priority",
    "#work": "List",
    "@phone": "Tag",
  };

  return [
    el(
      "section",
      { className: "panel" },
      el("h2", { className: "panel__title" }, "Appearance"),
      el(
        "div",
        { className: "choices", role: "radiogroup", "aria-label": "Theme" },
        ...Object.entries(themes).map(([value, name]) =>
          el(
            "label",
            { className: "choices__option" },
            el("input", {
              type: "radio",
              name: "theme",
              value,
              checked: themeChoice === value,
              dataset: { focus: `theme-${value}` },
            }),
            name
          )
        )
      ),
      el("h3", { className: "panel__subtitle" }, "Colour"),
      el(
        "div",
        { className: "choices", role: "radiogroup", "aria-label": "Colour" },
        ...Object.entries(PALETTES).map(([value, { name, color }]) => {
          const sample = el("span", { className: "dot dot--large" });
          sample.style.backgroundColor = color;
          return el(
            "label",
            { className: "choices__option" },
            el("input", {
              type: "radio",
              name: "palette",
              value,
              checked: palette === value,
              dataset: { focus: `palette-${value}` },
            }),
            sample,
            name
          );
        })
      )
    ),
    el(
      "section",
      { className: "panel" },
      el("h2", { className: "panel__title" }, "Backup"),
      el(
        "p",
        { className: "hint" },
        "Your tasks are kept only in this browser. Save a backup file to keep them safe or to move them to another device. Restoring adds missing tasks and never deletes any."
      ),
      el(
        "div",
        { className: "panel__actions" },
        el(
          "button",
          {
            className: "button button--primary",
            type: "button",
            dataset: { action: "save-backup", focus: "save-backup" },
          },
          "Save backup"
        ),
        el(
          "label",
          { className: "button button--file" },
          "Restore backup",
          el("input", {
            className: "visually-hidden",
            id: "backup-file",
            type: "file",
            accept: ".json,application/json",
            dataset: { focus: "backup-file" },
          })
        )
      )
    ),
    el(
      "section",
      { className: "panel" },
      el("h2", { className: "panel__title" }, "Tidy up"),
      el(
        "p",
        { className: "hint" },
        completedCount === 0
          ? "You have no completed tasks to delete."
          : `You have ${completedCount} completed ${completedCount === 1 ? "task" : "tasks"}.`
      ),
      completedCount > 0 &&
        el(
          "div",
          { className: "panel__actions" },
          el(
            "button",
            {
              className: "button button--danger",
              type: "button",
              dataset: { action: "clear-completed" },
            },
            "Delete completed tasks"
          )
        )
    ),
    el(
      "section",
      { className: "panel" },
      el("h2", { className: "panel__title" }, "Samples"),
      el(
        "p",
        { className: "hint" },
        hasSamples()
          ? "Removing the samples keeps everything you made yourself."
          : "Fill the app with example tasks and habits to see what it can do. You can remove them at any time."
      ),
      el(
        "div",
        { className: "panel__actions" },
        hasSamples()
          ? actionButton("Remove samples", "remove-samples")
          : actionButton("Add samples", "add-samples")
      )
    ),
    el(
      "section",
      { className: "panel" },
      el("h2", { className: "panel__title" }, "Faster typing"),
      el(
        "p",
        { className: "hint" },
        "End a task with these words when you add it, such as: Pay rent tomorrow !high #personal"
      ),
      el(
        "dl",
        { className: "shortcuts" },
        ...Object.entries(quickWords).flatMap(([words, meaning]) => [
          el("dt", {}, el("kbd", {}, words)),
          el("dd", {}, meaning),
        ])
      )
    ),
    el(
      "section",
      { className: "panel" },
      el("h2", { className: "panel__title" }, "Keyboard shortcuts"),
      el(
        "dl",
        { className: "shortcuts" },
        ...Object.entries(shortcuts).flatMap(([key, action]) => [
          el("dt", {}, el("kbd", {}, key)),
          el("dd", {}, action),
        ])
      )
    ),
  ];
}

// ---------- 5. Menu ----------

function buildMenuLink(address, name, mark, count, isCurrent) {
  return el(
    "li",
    {},
    el(
      "a",
      {
        className: "menu__link",
        href: address,
        "aria-current": isCurrent ? "page" : null,
        dataset: { focus: `menu-${address}` },
      },
      mark,
      el("span", { className: "menu__name" }, name),
      // While the timer runs, focus.js writes the time left here.
      address === "#focus" && el("span", { className: "menu__count", id: "menu-timer" }),
      count > 0 &&
        el("span", { className: "menu__count" }, String(count), el("span", { className: "visually-hidden" }, " to do"))
    )
  );
}

function renderMenu(route) {
  const today = getToday();
  const pending = tasks.filter((task) => !task.completed);
  const counts = {
    today: pending.filter((task) => task.dueDate !== "" && task.dueDate <= today).length,
    upcoming: pending.filter((task) => task.dueDate > today).length,
    important: pending.filter((task) => task.priority === "high").length,
    all: pending.length,
  };
  const isSearching = searchText.trim() !== "";
  const pageLink = (page) =>
    buildMenuLink(
      `#${page}`,
      PAGES[page].title,
      icon(PAGES[page].icon),
      counts[page] ?? 0,
      !isSearching && route.page === page
    );

  const tags = getTags().slice(0, 6);
  const items = [
    el(
      "ul",
      { role: "list" },
      ...["home", "today", "upcoming", "calendar", "board", "important", "all"].map(pageLink)
    ),
    el(
      "ul",
      { className: "menu__group", role: "list" },
      ...["habits", "focus", "progress"].map(pageLink)
    ),
    el(
      "div",
      { className: "menu__header" },
      el("h2", {}, "Lists"),
      el(
        "button",
        {
          className: "icon-button",
          type: "button",
          "aria-label": "New list",
          title: "New list",
          dataset: { action: "new-list", focus: "new-list" },
        },
        icon("plus")
      )
    ),
    el(
      "ul",
      { role: "list" },
      ...lists.map((list) =>
        buildMenuLink(
          `#list/${encodeURIComponent(list.id)}`,
          list.name,
          dot(list.color),
          pending.filter((task) => task.listId === list.id).length,
          !isSearching && route.page === "list" && route.detail === list.id
        )
      )
    ),
    tags.length > 0 && el("div", { className: "menu__header" }, el("h2", {}, "Tags")),
    tags.length > 0 &&
      el(
        "ul",
        { className: "menu__tags", role: "list" },
        ...tags.map((tag) =>
          el(
            "li",
            {},
            el(
              "a",
              {
                className: "tag",
                href: `#tag/${encodeURIComponent(tag)}`,
                "aria-current": !isSearching && route.page === "tag" && route.detail === tag ? "page" : null,
                dataset: { focus: `menu-tag-${tag}` },
              },
              `@${tag}`
            )
          )
        )
      ),
  ];
  menu.replaceChildren(...items.filter(Boolean));
  menuFooter.replaceChildren(pageLink("settings"));
}

// ---------- 6. Drawing the whole screen ----------

function renderHeader(route, isSearching) {
  const list = route.page === "list" ? findList(route.detail) : null;
  const longToday = formatDate(getToday(), { weekday: "long", day: "numeric", month: "long" });
  let title = list ? list.name : route.page === "tag" ? `@${route.detail}` : PAGES[route.page].title;
  let subtitle = "";

  if (isSearching) {
    title = "Search results";
    subtitle = `For "${searchText.trim()}"`;
  } else if (route.page === "home") {
    title = getGreeting();
    subtitle = longToday;
  } else if (route.page === "today") {
    subtitle = longToday;
  } else if (route.page === "important") {
    subtitle = "High priority tasks, soonest first";
  } else if (route.page === "focus") {
    subtitle = "Work on one thing, then take a short break";
  } else if (route.page === "board") {
    subtitle = "Drag a card to move it, or use the menu on the card";
  } else if (route.page === "habits") {
    subtitle = "Tap a day to mark it done";
  }

  viewTitle.textContent = title;
  viewSubtitle.textContent = subtitle;
  document.title = route.page === "home" ? "To-Do List" : `${title} - To-Do List`;

  const day = route.page === "calendar" ? route.detail : getToday();
  const placeholders = {
    today: "Add a task for today",
    upcoming: "Add a task for tomorrow",
    calendar: `Add a task for ${formatDate(day, { day: "numeric", month: "long" })}`,
    important: "Add an important task",
    list: list ? `Add a task to ${list.name}` : "",
    tag: `Add a task with ${title}`,
    habits: "Add a habit",
  };
  const isHabits = route.page === "habits";
  quickAddInput.setAttribute("aria-label", isHabits ? "New habit" : "New task");
  document.querySelector("#more-options").hidden = isHabits;
  quickAddInput.placeholder = placeholders[route.page] ?? "Add a task";
  quickAdd.hidden = isSearching || ["focus", "progress", "settings"].includes(route.page);
  toolbar.hidden = isSearching || !["all", "list", "tag"].includes(route.page);
  editListButton.hidden = isSearching || list === null;

  sortSelect.value = currentSort;
  filters.querySelectorAll("button").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.filter === currentFilter));
  });
}

// Shows what the app understood while the user types, before anything is added.
function renderQuickAddPreview() {
  if (getRoute().page === "habits") {
    quickAddPreview.textContent = "";
    return;
  }

  // Besides the text, are there any values?
  if (Object.keys(readQuickAdd(quickAddInput.value)).length > 1) {
    const task = cleanTask({ ...getQuickAddValues(quickAddInput.value), id: "" });
    quickAddPreview.replaceChildren(`"${task.text}" `, buildTaskInfo(task, true));
  } else if (getRoute().page === "home" && quickAddInput.value === "") {
    quickAddPreview.textContent = "Tip: try Pay rent tomorrow !high #personal";
  } else {
    quickAddPreview.textContent = "";
  }
}

// Finds a control by its data-focus name. Returns false when it is not on the screen.
function focusControl(name) {
  const control = document.querySelector(`[data-focus="${CSS.escape(name)}"]`);
  if (!control) return false;
  control.focus({ preventScroll: true });
  return document.activeElement === control;
}

function focusTitle() {
  viewTitle.focus({ preventScroll: true });
}

function render() {
  const route = getRoute();
  const isSearching = searchText.trim() !== "";
  // Redrawing replaces the control being used, so remember it and focus the new one.
  const focused = document.activeElement;
  const focusName = focused?.dataset.focus;

  renderHeader(route, isSearching);
  renderMenu(route);

  const content = isSearching ? buildSearch() : PAGES[route.page].build(route);
  view.replaceChildren(...content.filter(Boolean));
  renderQuickAddPreview();
  showTimer();

  if (focusName && !focused.isConnected && !focusControl(focusName)) focusTitle();
}

function showSaveError(hasFailed) {
  saveError.textContent = hasFailed
    ? "Your changes could not be saved. They will be lost when you close this page."
    : "";
}
