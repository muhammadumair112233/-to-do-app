// Draws the screen from the data. render() at the bottom redraws everything.

// ---------- 1. What the user is looking at ----------

let searchText = "";
let currentFilter = "all"; // "all", "pending" or "completed"
let currentSort = loadSort();

const viewTitle = document.querySelector("#view-title");
const viewSubtitle = document.querySelector("#view-subtitle");
const view = document.querySelector("#view");
const menu = document.querySelector("#menu");
const toolbar = document.querySelector("#toolbar");
const filters = document.querySelector("#filters");
const sortSelect = document.querySelector("#sort-select");
const quickAdd = document.querySelector("#quick-add");
const quickAddInput = document.querySelector("#quick-add-input");
const editListButton = document.querySelector("#edit-list-button");
const saveError = document.querySelector("#save-error");

const PAGES = {
  home: { title: "Home", icon: "home", build: buildHome },
  today: { title: "Today", icon: "today", build: buildToday },
  upcoming: { title: "Upcoming", icon: "upcoming", build: buildUpcoming },
  calendar: { title: "Calendar", icon: "calendar", build: buildCalendar },
  important: { title: "Important", icon: "flag", build: buildImportant },
  all: { title: "All tasks", icon: "all", build: buildAll },
  settings: { title: "Settings", icon: "settings", build: buildSettings },
  list: { build: buildAll }, // its title is the name of the list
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
  if (page === "list") return { listId: detail };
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

  element.append(...children.filter((child) => child !== null && child !== false));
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

function emptyState(title, text) {
  return el(
    "div",
    { className: "empty" },
    el("p", { className: "empty__title" }, title),
    el("p", {}, text)
  );
}

function progressBar(done, total, label) {
  const bar = el("progress", { className: "progress", "aria-label": label });
  bar.max = total || 1; // the maximum must be more than 0
  bar.value = done;
  return bar;
}

// ---------- 3. Tasks ----------

function buildTaskInfo(task, showList) {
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
function buildSection(title, sectionTasks, { showList = true, link = null, style = "" } = {}) {
  if (sectionTasks.length === 0) return null;

  return el(
    "section",
    { className: "section" },
    el(
      "div",
      { className: "section__header" },
      el("h2", { className: `section__title ${style}` }, title),
      el("span", { className: "section__count" }, String(sectionTasks.length)),
      link && el("a", { className: "section__link", href: link }, "See all")
    ),
    buildTaskList(sectionTasks, showList)
  );
}

// ---------- 4. Pages. Each one returns the elements to show. ----------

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
  const overdue = sortTasks(pending.filter(isOverdue), "due");
  const dueToday = sortTasks(pending.filter((task) => task.dueDate === today), "priority");
  const upcoming = sortTasks(pending.filter((task) => task.dueDate > today), "due");
  const noDate = pending.filter((task) => task.dueDate === "").reverse(); // newest first

  let message = null;
  if (tasks.length === 0) {
    message = emptyState("Your list is empty", "Type your first task above and press Enter.");
  } else if (pending.length === 0) {
    message = emptyState("Everything is done", "Enjoy the break, or add your next task above.");
  }

  return [
    buildTodayProgress(overdue.length + dueToday.length),
    buildWeek(),
    el(
      "div",
      { className: "home" },
      el(
        "div",
        { className: "home__tasks" },
        message,
        buildSection("Overdue", overdue, { style: "section__title--late" }),
        buildSection("Today", dueToday),
        buildSection("Coming up", upcoming.slice(0, 5), { link: "#upcoming" }),
        buildSection("No due date", noDate.slice(0, 5), { link: "#all" })
      ),
      buildListProgress()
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
    buildSection("Overdue", sortTasks(overdue, "due"), { style: "section__title--late" }),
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

// Used for "All tasks" and for each list.
function buildAll({ page, detail }) {
  const showList = page === "all";
  const pageTasks = showList ? tasks : tasks.filter((task) => task.listId === detail);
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
    [task.text, task.notes, ...task.steps.map((step) => step.text)].some((part) =>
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

function buildSettings() {
  const completedCount = tasks.filter((task) => task.completed).length;
  const themes = { system: "Same as device", light: "Light", dark: "Dark" };
  const shortcuts = { N: "New task", "/": "Search", Enter: "Add or save", Esc: "Close a window" };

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

  menu.replaceChildren(
    el(
      "ul",
      { role: "list" },
      ...["home", "today", "upcoming", "calendar", "important", "all"].map(pageLink)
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
    el("ul", { className: "menu__last", role: "list" }, pageLink("settings"))
  );
}

// ---------- 6. Drawing the whole screen ----------

function renderHeader(route, isSearching) {
  const list = route.page === "list" ? findList(route.detail) : null;
  const longToday = formatDate(getToday(), { weekday: "long", day: "numeric", month: "long" });
  let title = list ? list.name : PAGES[route.page].title;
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
  };
  quickAddInput.placeholder = placeholders[route.page] ?? "Add a task";
  quickAdd.hidden = isSearching || route.page === "settings";
  toolbar.hidden = isSearching || !["all", "list"].includes(route.page);
  editListButton.hidden = isSearching || list === null;

  sortSelect.value = currentSort;
  filters.querySelectorAll("button").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.filter === currentFilter));
  });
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

  if (focusName && !focused.isConnected && !focusControl(focusName)) focusTitle();
}

function showSaveError(hasFailed) {
  saveError.textContent = hasFailed
    ? "Your changes could not be saved. They will be lost when you close this page."
    : "";
}
