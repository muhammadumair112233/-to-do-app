// ---------- 1. Page elements ----------

const taskForm = document.querySelector("#task-form");
const taskInput = document.querySelector("#task-input");
const dueDateInput = document.querySelector("#due-date-input");
const prioritySelect = document.querySelector("#priority-select");
const taskError = document.querySelector("#task-error");
const taskList = document.querySelector("#task-list");
const emptyMessage = document.querySelector("#empty-message");
const undoBar = document.querySelector("#undo-bar");
const undoMessage = document.querySelector("#undo-message");
const undoButton = document.querySelector("#undo-button");
const saveError = document.querySelector("#save-error");
const filters = document.querySelector("#filters");
const searchInput = document.querySelector("#search-input");
const sortSelect = document.querySelector("#sort-select");
const progress = document.querySelector("#progress");
const progressText = document.querySelector("#progress-text");
const progressBar = document.querySelector("#progress-bar");

const UNDO_TIME_MS = 8000;
const STORAGE_KEY = "todo-app.tasks";
const SORT_KEY = "todo-app.sort";
const PRIORITY_ORDER = { high: 1, medium: 2, low: 3 };
const PRIORITY_LABELS = {
  high: "High priority",
  medium: "Medium priority",
  low: "Low priority",
};
const EMPTY_MESSAGES = {
  all: "No tasks yet. Add your first one above.",
  pending: "No pending tasks. Everything is done.",
  completed: "No completed tasks yet.",
};

// ---------- 2. State (the app's data) ----------

// The single source of truth: the screen is always drawn from this array.
let tasks = loadTasks();

// The last deleted task and its old position, or null when there is nothing to undo.
let lastDeleted = null;
let undoTimer = null;

// The task being edited, with the values entered so far, or null when nothing is.
let editing = null;

// Which tasks are shown: "all", "pending" or "completed".
let currentFilter = "all";

// The text in the search box. Empty means "show everything".
let searchText = "";

// The order of the list: "added", "priority" or "due".
let currentSort = loadSort();

function matchesFilter(task) {
  if (currentFilter === "pending") return !task.completed;
  if (currentFilter === "completed") return task.completed;
  return true;
}

// Compares in lower case, so "MILK" finds "Buy milk".
function matchesSearch(task) {
  return task.text.toLowerCase().includes(searchText.trim().toLowerCase());
}

// Tells sort() which of two tasks comes first:
// below 0 means a, above 0 means b, and 0 means keep the order they were added in.
function compareTasks(a, b) {
  if (currentSort === "added") return 0;
  if (a.completed !== b.completed) return a.completed ? 1 : -1; // finished tasks go last

  if (currentSort === "priority") {
    return (PRIORITY_ORDER[a.priority] ?? 4) - (PRIORITY_ORDER[b.priority] ?? 4);
  }

  // Tasks without a date get a date far in the future, so they come last.
  const dateA = a.dueDate || "9999-12-31";
  const dateB = b.dueDate || "9999-12-31";
  if (dateA === dateB) return 0;
  return dateA < dateB ? -1 : 1;
}

// Calculated from the state each time, so it can never be out of date.
// filter() makes a new array, so sorting it does not change the order in "tasks".
function getVisibleTasks() {
  return tasks
    .filter((task) => matchesFilter(task) && matchesSearch(task))
    .sort(compareTasks);
}

// ---------- 3. Storage (keep the data after the page closes) ----------

function isValidTask(task) {
  return (
    task !== null &&
    typeof task === "object" &&
    typeof task.id === "string" &&
    typeof task.text === "string" &&
    typeof task.completed === "boolean"
  );
}

function loadTasks() {
  try {
    // Local storage returns null the first time, so use an empty list instead.
    const savedTasks = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? [];
    return Array.isArray(savedTasks) ? savedTasks.filter(isValidTask) : [];
  } catch (error) {
    // Damaged data must not stop the app from opening.
    console.error("Could not load saved tasks:", error);
    return [];
  }
}

function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    saveError.textContent = "";
  } catch (error) {
    // Saving can fail if storage is full or blocked by the browser.
    console.error("Could not save tasks:", error);
    saveError.textContent =
      "Your tasks could not be saved. They will be lost when you close this page.";
  }
}

function loadSort() {
  try {
    const savedSort = localStorage.getItem(SORT_KEY);
    return ["added", "priority", "due"].includes(savedSort) ? savedSort : "added";
  } catch (error) {
    console.error("Could not load the sort order:", error);
    return "added";
  }
}

function saveSort() {
  try {
    localStorage.setItem(SORT_KEY, currentSort);
  } catch (error) {
    // Sorting still works, but it will not be remembered.
    console.error("Could not save the sort order:", error);
  }
}

// Every action ends with this, so a change can never be shown but not saved.
function saveAndRender() {
  saveTasks();
  render();
}

// ---------- 4. Actions (change the data) ----------

// The time plus a random number. crypto.randomUUID() would be shorter, but browsers
// remove it on plain http:// pages, such as when testing from a phone over Wi-Fi.
function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function addTask(text, dueDate, priority) {
  const task = {
    id: createId(),
    text: text,
    completed: false,
    dueDate: dueDate, // text such as "2026-12-20", or "" when there is no date
    priority: priority, // "high", "medium", "low", or "" when there is none
    createdAt: Date.now(),
  };

  tasks.push(task);
  // A new task is pending, so the Completed filter would hide it.
  if (currentFilter === "completed") currentFilter = "all";
  // A search could hide it too.
  if (!matchesSearch(task)) {
    searchText = "";
    searchInput.value = "";
  }
  saveAndRender();
}

function toggleTask(id) {
  tasks = tasks.map((task) =>
    task.id === id ? { ...task, completed: !task.completed } : task
  );
  saveAndRender();
}

function deleteTask(id) {
  const index = tasks.findIndex((task) => task.id === id);
  if (index === -1) return;

  lastDeleted = { task: tasks[index], index: index };
  tasks = tasks.filter((task) => task.id !== id);

  saveAndRender();
  showUndoBar();
}

function undoDelete() {
  if (lastDeleted === null) return;

  const { task, index } = lastDeleted;
  // At position "index", remove 0 items and insert the task.
  tasks.splice(index, 0, task);

  saveAndRender();
  hideUndoBar();
  focusTask(task.id);
}

// "changes" holds only the values to replace, such as { text: "Buy milk" }.
function updateTask(id, changes) {
  tasks = tasks.map((task) => (task.id === id ? { ...task, ...changes } : task));
  saveAndRender();
}

function startEditing(id) {
  // Save a task that is already open. If its text is blank, stay there instead.
  if (editing !== null && !saveEdit()) return;

  const task = tasks.find((task) => task.id === id);
  if (!task) return;

  // Tasks saved by an older version can lack a date or priority, so use "" for them.
  editing = {
    id: id,
    text: task.text,
    dueDate: task.dueDate ?? "",
    priority: task.priority ?? "",
  };
  render();
  focusTask(id, ".task__edit-input");
}

// Returns true when the edit was saved, and false when the text was blank.
function saveEdit() {
  const { id, dueDate, priority } = editing;
  const text = editing.text.trim();

  if (text === "") {
    taskList.querySelector(".task__edit-error").textContent =
      "Enter some text, or choose Cancel.";
    focusTask(id, ".task__edit-input");
    return false;
  }

  editing = null;
  updateTask(id, { text, dueDate, priority });
  focusTask(id, '[data-action="edit"]');
  return true;
}

function cancelEdit() {
  const { id } = editing;

  editing = null;
  render();
  focusTask(id, '[data-action="edit"]');
}

function setFilter(filter) {
  // Finish an open edit first. If its text is blank, stay there instead.
  if (editing !== null && !saveEdit()) return;

  currentFilter = filter;
  render();
  filters.querySelector(`[data-filter="${filter}"]`).focus();
}

function setSearch(text) {
  if (editing !== null) {
    // Finish an open edit first. If its text is blank, undo the typing and stay there.
    if (!saveEdit()) {
      searchInput.value = searchText;
      return;
    }
    // Saving moves focus to the task, so bring it back to the search box.
    searchInput.focus();
  }

  searchText = text;
  render();
}

function setSort(sort) {
  currentSort = sort;
  saveSort();
  render();
}

// ---------- 5. Rendering (draw the data on the screen) ----------

// Today in the user's own time zone, in the same format as dueDate: "2026-12-20".
function getToday() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function createDueDate(task) {
  const today = getToday();
  // Dates written year-month-day are in the right order even when compared as text.
  const isOverdue = !task.completed && task.dueDate < today;

  // "T00:00" means midnight here. Without it, some time zones show the day before.
  const date = new Date(`${task.dueDate}T00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const due = document.createElement("span");
  due.className = isOverdue ? "task__due task__due--overdue" : "task__due";
  due.textContent = isOverdue ? `Overdue: ${date}` : `Due ${date}`;
  if (task.dueDate === today) due.textContent = "Due today";
  return due;
}

function createPriority(task) {
  const priority = document.createElement("span");
  priority.className = `priority priority--${task.priority}`;
  priority.textContent = PRIORITY_LABELS[task.priority];
  return priority;
}

// The line below the task name. It stays empty when there is no priority or date.
function createTaskInfo(task) {
  const info = document.createElement("span");
  info.className = "task__info";
  if (PRIORITY_LABELS[task.priority]) info.append(createPriority(task));
  if (task.dueDate) info.append(createDueDate(task));
  return info;
}

// A label with a control inside it, for the edit form.
function createField(labelText, control, name) {
  control.className = "field__input";
  control.value = editing[name];
  control.dataset.field = name; // tells the input event which value changed

  const field = document.createElement("label");
  field.className = "field";
  field.append(labelText, control);
  return field;
}

function createButton(label, className, taskText) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `button ${className}`;
  button.textContent = label;
  button.dataset.action = label.toLowerCase(); // "edit", "delete", "save" or "cancel"
  // Screen readers hear "Delete: Buy milk" instead of only "Delete".
  button.setAttribute("aria-label", `${label}: ${taskText}`);
  return button;
}

function createEditForm(task) {
  const form = document.createElement("form");
  form.className = "task__edit-form";

  const input = document.createElement("input");
  input.className = "task__edit-input";
  input.type = "text";
  input.value = editing.text;
  input.dataset.field = "text";
  input.autocomplete = "off";
  input.setAttribute("aria-label", "Edit task");
  input.setAttribute("aria-describedby", "edit-error");

  const dueInput = document.createElement("input");
  dueInput.type = "date";
  dueInput.max = "9999-12-31";

  // Copy the dropdown from the add form, so the choices are written in one place only.
  const priorityInput = prioritySelect.cloneNode(true);
  priorityInput.removeAttribute("id");

  const actions = document.createElement("div");
  actions.className = "task__actions";

  const saveButton = createButton("Save", "button--primary", task.text);
  saveButton.type = "submit"; // also makes the Enter key save

  const error = document.createElement("p");
  error.className = "task__edit-error";
  error.id = "edit-error";
  error.setAttribute("role", "alert");

  actions.append(saveButton, createButton("Cancel", "button--quiet", task.text));
  form.append(
    input,
    createField("Due date", dueInput, "dueDate"),
    createField("Priority", priorityInput, "priority"),
    actions,
    error
  );

  return form;
}

function createTaskElement(task) {
  const item = document.createElement("li");
  item.className = "task";
  item.dataset.id = task.id;

  if (editing !== null && editing.id === task.id) {
    item.append(createEditForm(task));
    return item;
  }

  const label = document.createElement("label");
  label.className = "task__label";

  const checkbox = document.createElement("input");
  checkbox.className = "task__checkbox";
  checkbox.type = "checkbox";
  checkbox.checked = task.completed;

  const text = document.createElement("span");
  text.className = "task__text";
  // textContent shows typed text as plain text, so it can never run as code.
  text.textContent = task.text;

  const actions = document.createElement("div");
  actions.className = "task__actions";

  const details = document.createElement("span");
  details.className = "task__details";
  details.append(text);
  if (task.dueDate || task.priority) details.append(createTaskInfo(task));

  label.append(checkbox, details);
  actions.append(
    createButton("Edit", "button--quiet", task.text),
    createButton("Delete", "button--danger", task.text)
  );
  item.append(label, actions);

  return item;
}

function renderFilters() {
  filters.querySelectorAll("[data-filter]").forEach((button) => {
    button.setAttribute("aria-pressed", button.dataset.filter === currentFilter);
  });
}

function renderProgress() {
  // Uses all tasks, not only the visible ones, so filtering never changes it.
  const completedCount = tasks.filter((task) => task.completed).length;

  progress.hidden = tasks.length === 0;
  progressText.textContent = `${completedCount} of ${tasks.length} completed`;
  progressBar.max = tasks.length || 1; // the maximum must be more than 0
  progressBar.value = completedCount;
}

function getEmptyMessage() {
  if (tasks.length === 0) return EMPTY_MESSAGES.all;
  if (searchText.trim() !== "") return `No tasks here match "${searchText.trim()}".`;
  return EMPTY_MESSAGES[currentFilter];
}

function render() {
  const visibleTasks = getVisibleTasks();

  taskList.replaceChildren(...visibleTasks.map(createTaskElement));
  emptyMessage.hidden = visibleTasks.length > 0;
  emptyMessage.textContent = getEmptyMessage();

  renderFilters();
  renderProgress();
}

// render() creates new elements, so keyboard focus must be put back afterwards.
// It focuses the checkbox unless another part of the task is asked for.
function focusTask(id, selector = ".task__checkbox", options = {}) {
  const element = taskList.querySelector(`[data-id="${id}"] ${selector}`);
  // A filter can hide the task, for example after ticking it under "Pending".
  if (element) element.focus(options);
  else taskList.focus({ preventScroll: true });
}

function showUndoBar() {
  undoMessage.textContent = `Deleted "${lastDeleted.task.text}"`;
  undoBar.hidden = false;
  undoButton.focus();

  // Cancel the previous countdown, in case two tasks are deleted quickly.
  clearTimeout(undoTimer);
  undoTimer = setTimeout(hideUndoBar, UNDO_TIME_MS);
}

function hideUndoBar() {
  // Hiding a focused button would lose the keyboard user's place.
  if (document.activeElement === undoButton) {
    taskList.focus({ preventScroll: true });
  }

  clearTimeout(undoTimer);
  undoBar.hidden = true;
  lastDeleted = null;
}

// ---------- 6. Events (react to the user) ----------

taskForm.addEventListener("submit", (event) => {
  // Stop the browser's default behaviour, which is to reload the page.
  event.preventDefault();

  const text = taskInput.value.trim();

  if (text === "") {
    taskError.textContent = "Enter a task first.";
    taskInput.focus();
    return;
  }

  addTask(text, dueDateInput.value, prioritySelect.value);
  taskForm.reset();
  taskError.textContent = "";
  taskInput.focus();
});

// Remove the error as soon as the user starts typing.
taskInput.addEventListener("input", () => {
  taskError.textContent = "";
});

// One listener on the list handles every task, including tasks added later.
taskList.addEventListener("change", (event) => {
  if (!event.target.matches(".task__checkbox")) return;

  const id = event.target.closest(".task").dataset.id;
  toggleTask(id);
  // Sorting can move a ticked task to the end. Do not scroll the page after it.
  focusTask(id, ".task__checkbox", { preventScroll: true });
});

taskList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;

  const id = button.closest(".task").dataset.id;
  const action = button.dataset.action;

  if (action === "edit") startEditing(id);
  if (action === "cancel") cancelEdit();
  if (action === "delete") deleteTask(id);
  // "save" is handled by the submit event below, together with the Enter key.
});

taskList.addEventListener("submit", (event) => {
  event.preventDefault();
  saveEdit();
});

// Remember unfinished changes, so redrawing the list does not lose them.
taskList.addEventListener("input", (event) => {
  const field = event.target.dataset.field; // "text", "dueDate" or "priority"
  if (!field) return;

  editing[field] = event.target.value;
  if (field === "text") taskList.querySelector(".task__edit-error").textContent = "";
});

taskList.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && event.target.closest(".task__edit-form")) {
    cancelEdit();
  }
});

undoButton.addEventListener("click", undoDelete);

filters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-filter]");
  if (button) setFilter(button.dataset.filter);
});

searchInput.addEventListener("input", () => setSearch(searchInput.value));

sortSelect.addEventListener("change", () => setSort(sortSelect.value));

// Runs when another tab changes the tasks, so two open tabs do not overwrite each other.
window.addEventListener("storage", (event) => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;

  tasks = loadTasks();
  // Redrawing now would interrupt typing. The list is redrawn when the edit ends.
  const isStillEditing =
    editing !== null && getVisibleTasks().some((task) => task.id === editing.id);
  if (isStillEditing) return;

  // The other tab may have deleted the task that was being edited here.
  editing = null;
  render();
});

// ---------- 7. Start the app ----------

sortSelect.value = currentSort;
render();
