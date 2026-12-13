// Reacts to the user: clicks, typing, windows, shortcuts and the menu.

// ---------- 1. Message at the bottom, with Undo ----------

const TOAST_TIME_MS = 8000;

const toast = document.querySelector("#toast");
const toastMessage = document.querySelector("#toast-message");
const toastButton = document.querySelector("#toast-button");

let undoAction = null;
let toastTimer = null;

function showToast(message, undo = null) {
  toastMessage.textContent = message;
  undoAction = undo;
  toastButton.hidden = undo === null;
  toast.classList.add("toast--visible");

  // Cancel the previous countdown, in case two messages appear quickly.
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, TOAST_TIME_MS);
}

function hideToast() {
  // Hiding a focused button would lose the keyboard user's place.
  if (document.activeElement === toastButton) focusTitle();

  clearTimeout(toastTimer);
  toast.classList.remove("toast--visible");
  toastMessage.textContent = "";
  toastButton.hidden = true;
  undoAction = null;
}

toastButton.addEventListener("click", () => {
  const undo = undoAction;
  hideToast();
  if (undo) undo();
});

// ---------- 2. Quick add ----------

const quickAddError = document.querySelector("#quick-add-error");

quickAdd.addEventListener("submit", (event) => {
  // Stop the browser's default behaviour, which is to reload the page.
  event.preventDefault();

  const isHabit = getRoute().page === "habits";
  const text = quickAddInput.value.trim();
  if (text === "") {
    quickAddError.textContent = isHabit ? "Enter a habit first." : "Enter a task first.";
    quickAddInput.focus();
    return;
  }
  if (isHabit) {
    quickAdd.reset();
    addHabit(text);
    quickAddInput.focus();
    return;
  }

  // A new task is pending, so the Completed filter would hide it.
  if (currentFilter === "completed") currentFilter = "all";
  quickAdd.reset();
  addFromQuickAdd(text);
  quickAddInput.focus();
});

function getQuickAddValues(text) {
  const pageValues = getNewTaskValues();
  const values = { ...pageValues, ...readQuickAdd(text) };
  // On a tag's page, keep that tag and add the typed ones.
  values.tags = [...(pageValues.tags ?? []), ...(values.tags ?? [])];
  // A repeating task needs a first date.
  if (values.repeat && !values.dueDate) values.dueDate = getToday();
  return values;
}

function addFromQuickAdd(text) {
  announceIfHidden(addTask(getQuickAddValues(text)));
}

// The new task may belong to another page, so say that it worked.
function announceIfHidden(task) {
  if (view.querySelector(`[data-id="${CSS.escape(task.id)}"]`)) return;
  showToast(`Added "${task.text}"`);
}

// Remove the error as soon as the user starts typing.
quickAddInput.addEventListener("input", () => {
  quickAddError.textContent = "";
  renderQuickAddPreview();
});

// ---------- 3. Windows (dialogs) ----------

let returnFocusTo = null;

function openDialog(dialog) {
  returnFocusTo = document.activeElement?.dataset.focus ?? null;
  dialog.showModal();
}

// After a window closes, go back to the control that opened it.
document.querySelectorAll("dialog").forEach((dialog) => {
  dialog.addEventListener("close", () => {
    // A command can open another window. Focus belongs to that one now.
    if (document.querySelector("dialog[open]")) return;
    if (returnFocusTo && !focusControl(returnFocusTo)) focusTitle();
    returnFocusTo = null;
  });
});

// Deleting moves focus to Undo, so the window must not take it back.
function closeDialogWithoutFocus(dialog) {
  returnFocusTo = null;
  dialog.close();
}

// ---------- 4. Task window ----------

const taskDialog = document.querySelector("#task-dialog");
const taskForm = document.querySelector("#task-form");
const taskText = document.querySelector("#task-text");
const taskNotes = document.querySelector("#task-notes");
const taskDue = document.querySelector("#task-due");
const taskRepeat = document.querySelector("#task-repeat");
const taskPriority = document.querySelector("#task-priority");
const taskListSelect = document.querySelector("#task-list-select");
const taskTags = document.querySelector("#task-tags");
const taskError = document.querySelector("#task-error");
const stepsList = document.querySelector("#steps-list");
const stepInput = document.querySelector("#step-input");

let openTaskId = null; // null means the window is adding a new task
let openSteps = []; // a copy, so Cancel can throw the changes away

function openTaskDialog(id, newValues = {}) {
  const task = id ? findTask(id) : cleanTask({ id: "", text: "", ...newValues });
  if (!task) return;

  openTaskId = id;
  openSteps = task.steps.map((step) => ({ ...step }));

  taskListSelect.replaceChildren(
    new Option("No list", ""),
    ...lists.map((list) => new Option(list.name, list.id))
  );
  taskText.value = task.text;
  taskNotes.value = task.notes;
  taskTags.value = task.tags.join(", ");
  taskDue.value = task.dueDate;
  taskRepeat.value = task.repeat;
  taskPriority.value = task.priority;
  taskListSelect.value = findList(task.listId) ? task.listId : "";
  taskError.textContent = "";
  stepInput.value = "";

  document.querySelector("#task-dialog-title").textContent = id ? "Edit task" : "New task";
  document.querySelector("#task-delete").hidden = !id;
  document.querySelector("#task-duplicate").hidden = !id;
  renderSteps();
  openDialog(taskDialog);
  taskText.focus();
}

function renderSteps() {
  stepsList.replaceChildren(
    ...openSteps.map((step, index) =>
      el(
        "li",
        { className: "steps__item" },
        el("input", {
          className: "check",
          type: "checkbox",
          checked: step.done,
          "aria-label": `Step done: ${step.text}`,
          dataset: { step: index },
        }),
        el("span", { className: step.done ? "steps__text steps__text--done" : "steps__text" }, step.text),
        el(
          "button",
          {
            className: "icon-button",
            type: "button",
            "aria-label": `Remove step: ${step.text}`,
            dataset: { action: "remove-step", step: index },
          },
          icon("close")
        )
      )
    )
  );
}

function addStep() {
  const text = stepInput.value.trim();
  if (text !== "") {
    openSteps.push({ text, done: false });
    stepInput.value = "";
    renderSteps();
  }
  stepInput.focus();
}

stepInput.addEventListener("keydown", (event) => {
  // Enter adds the step instead of saving the whole task.
  if (event.key !== "Enter" || event.isComposing) return;
  event.preventDefault();
  addStep();
});

stepsList.addEventListener("change", (event) => {
  const index = Number(event.target.dataset.step);
  openSteps[index].done = event.target.checked;
  renderSteps();
  stepsList.querySelector(`input[data-step="${index}"]`).focus();
});

taskForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const text = taskText.value.trim();
  if (text === "") {
    taskError.textContent = "Enter a name for the task.";
    taskText.focus();
    return;
  }
  if (taskDue.validity.badInput || taskDue.validity.rangeOverflow) {
    taskError.textContent = "Enter a complete due date, or clear it.";
    taskDue.focus();
    return;
  }
  if (taskRepeat.value !== "" && taskDue.value === "") {
    taskError.textContent = "Choose a due date, so the task knows when to repeat.";
    taskDue.focus();
    return;
  }

  // Keep a step that was typed but not added yet.
  if (stepInput.value.trim() !== "") addStep();

  const values = {
    text,
    notes: taskNotes.value.trim(),
    dueDate: taskDue.value,
    repeat: taskRepeat.value,
    priority: taskPriority.value,
    listId: taskListSelect.value,
    tags: cleanTags(taskTags.value.split(",")),
    steps: openSteps,
    sample: false, // an edited sample belongs to the user
  };

  // If another tab deleted the task meanwhile, save it as a new one.
  if (openTaskId && findTask(openTaskId)) {
    updateTask(openTaskId, values);
  } else {
    if (currentFilter === "completed") currentFilter = "all";
    quickAdd.reset();
    quickAddError.textContent = "";
    announceIfHidden(addTask(values));
  }
  taskDialog.close();
});

taskForm.addEventListener("input", () => {
  taskError.textContent = "";
});

// Keeps everything in the window, but saves it as a new task.
function duplicateOpenTask() {
  openTaskId = null;
  taskText.value = `${taskText.value.trim()} (copy)`;
  document.querySelector("#task-dialog-title").textContent = "New task";
  document.querySelector("#task-delete").hidden = true;
  document.querySelector("#task-duplicate").hidden = true;
  taskText.focus();
}

function deleteTask(id) {
  const task = findTask(id);
  if (!task) return;

  const undo = removeTasks((other) => other.id === id);
  showToast(`Deleted "${task.text}"`, () => {
    undo();
    if (!focusControl(`open-${id}`)) focusTitle();
  });
  toastButton.focus();
}

// ---------- 5. List and habit window ----------
// Both have a name and a colour, so they share one window.

const listDialog = document.querySelector("#list-dialog");
const listForm = document.querySelector("#list-form");
const listName = document.querySelector("#list-name");
const listError = document.querySelector("#list-error");

let openListId = null; // null means the window is adding a new list
let openKind = "list"; // "list" or "habit"

function openListDialog(id, kind = "list") {
  const newColor = LIST_COLORS[lists.length % LIST_COLORS.length];
  const saved = kind === "habit" ? findHabit(id) : findList(id);
  const list = saved ?? { name: "", color: newColor };

  openListId = id;
  openKind = kind;
  listName.value = list.name;
  listError.textContent = "";
  document.querySelector("#list-dialog-title").textContent = `${id ? "Edit" : "New"} ${kind}`;
  document.querySelector("#list-save").textContent = `Save ${kind}`;
  document.querySelector("#list-delete").textContent = `Delete ${kind}`;
  document.querySelector("#list-delete-hint").textContent =
    kind === "habit"
      ? "Deleting a habit also deletes its history."
      : "Deleting a list keeps its tasks. You will find them in All tasks.";
  document.querySelector("#list-delete").hidden = !id;
  document.querySelector("#list-delete-hint").hidden = !id;
  document.querySelector("#list-colors").replaceChildren(
    ...LIST_COLORS.map((color) =>
      el("input", {
        className: `swatch color-${color}`,
        type: "radio",
        name: "list-color",
        value: color,
        checked: color === list.color,
        title: color,
        "aria-label": color,
      })
    )
  );
  openDialog(listDialog);
  listName.focus();
}

listForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const name = listName.value.trim();
  if (name === "") {
    listError.textContent = `Enter a name for the ${openKind}.`;
    listName.focus();
    return;
  }

  const values = { name, color: listForm.elements["list-color"].value };
  if (openKind === "habit") {
    updateHabit(openListId, { ...values, sample: false });
  } else if (openListId && findList(openListId)) {
    updateList(openListId, values);
  } else {
    const list = addList(values);
    location.hash = `#list/${encodeURIComponent(list.id)}`;
  }
  listDialog.close();
});

listName.addEventListener("input", () => {
  listError.textContent = "";
});

function deleteOpenHabit() {
  const habit = findHabit(openListId);
  closeDialogWithoutFocus(listDialog);
  if (!habit) return; // another tab already deleted it

  showToast(`Deleted habit "${habit.name}"`, removeHabit(habit.id));
  toastButton.focus();
}

function deleteOpenList() {
  if (openKind === "habit") {
    deleteOpenHabit();
    return;
  }
  const list = findList(openListId);
  closeDialogWithoutFocus(listDialog);
  if (!list) return; // another tab already deleted it

  const undo = removeList(list.id);
  // That page no longer exists, so change the address too.
  history.replaceState(null, "", "#all");
  render();
  showToast(`Deleted list "${list.name}"`, undo);
  toastButton.focus();
}

// ---------- 6. Backup ----------

function saveBackup() {
  const file = new Blob([createBackup()], { type: "application/json" });
  const link = el("a", {
    href: URL.createObjectURL(file),
    download: `todo-backup-${getToday()}.json`,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  showToast("Backup saved to your downloads");
}

async function openBackup(input) {
  const [file] = input.files;
  if (!file) return;

  const added = restoreBackup(await file.text());
  if (added === null) showToast("That file is not a To-Do List backup.");
  else if (added === 0) showToast("Backup restored. No new tasks to add.");
  else showToast(`Added ${countTasks(added)} from the backup`);
  input.value = ""; // lets the same file be chosen again
}

// ---------- 7. Menu on phones ----------

const sidebar = document.querySelector("#sidebar");
const backdrop = document.querySelector("#backdrop");
const menuButton = document.querySelector("#menu-button");
const wideScreen = window.matchMedia("(min-width: 900px)");

function setMenuOpen(isOpen) {
  if (sidebar.classList.contains("sidebar--open") === isOpen) return;

  sidebar.classList.toggle("sidebar--open", isOpen);
  backdrop.hidden = !isOpen;
  menuButton.setAttribute("aria-expanded", String(isOpen));
  // "inert" stops clicks and the Tab key from reaching the page behind the menu.
  document.querySelector("#main").inert = isOpen;
  document.querySelector("#topbar").inert = isOpen;

  if (isOpen) sidebar.querySelector("a, button").focus();
  else if (!wideScreen.matches) menuButton.focus();
}

menuButton.addEventListener("click", () => setMenuOpen(true));
backdrop.addEventListener("click", () => setMenuOpen(false));
wideScreen.addEventListener("change", () => setMenuOpen(false));

// ---------- 8. Clicks ----------

// Every button with data-action="..." runs the function with the same name here.
const ACTIONS = {
  "new-task": () => {
    setMenuOpen(false);
    openTaskDialog(null, getNewTaskValues());
  },
  "more-options": () => openTaskDialog(null, getQuickAddValues(quickAddInput.value)),
  "duplicate-task": duplicateOpenTask,
  "edit-task": (button) => openTaskDialog(button.dataset.id),
  "delete-task": (button) => deleteTask(button.dataset.id),
  "delete-open-task": () => {
    closeDialogWithoutFocus(taskDialog);
    deleteTask(openTaskId);
  },
  "add-step": addStep,
  "remove-step": (button) => {
    openSteps.splice(Number(button.dataset.step), 1);
    renderSteps();
    stepInput.focus();
  },
  "new-list": () => {
    setMenuOpen(false);
    openListDialog(null);
  },
  "edit-list": () => openListDialog(getRoute().detail),
  "add-habit": (button) => {
    addHabit(button.dataset.name);
    focusTitle();
  },
  "edit-habit": (button) => openListDialog(button.dataset.id, "habit"),
  "toggle-habit": (button) => toggleHabit(button.dataset.id, button.dataset.day),
  "open-commands": openCommands,
  "delete-open-list": deleteOpenList,
  "close-dialog": (button) => button.closest("dialog").close(),
  filter: (button) => {
    currentFilter = button.dataset.filter;
    render();
  },
  "pick-day": (button) => {
    // replaceState keeps the Back button useful: one step, not one per day clicked.
    history.replaceState(null, "", `#calendar/${button.dataset.day}`);
    render();
  },
  "move-overdue": () => {
    const count = tasks.filter(isOverdue).length;
    showToast(`Moved ${countTasks(count)} to today`, moveToToday(isOverdue));
  },
  "add-samples": () => showToast("Samples added", addSamples()),
  "remove-samples": () => showToast("Samples removed", removeSamples()),
  "timer-mode": (button) => setTimerMode(button.dataset.mode),
  "timer-toggle": () => (isTimerRunning() ? pauseTimer() : startTimer()),
  "timer-reset": () => setTimerMode(timer.mode),
  "timer-done": (button) => finishTask(button.dataset.id),
  "save-backup": saveBackup,
  "clear-completed": () => {
    const count = tasks.filter((task) => task.completed).length;
    const undo = removeTasks((task) => task.completed);
    showToast(`Deleted ${countTasks(count)}`, undo);
    toastButton.focus();
  },
};

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (button) ACTIONS[button.dataset.action](button);

  // Choosing a page in the menu closes it on phones, even if it is the current page.
  if (event.target.closest("#sidebar a")) setMenuOpen(false);
});

document.querySelector("#theme-button").addEventListener("click", () => {
  setTheme(getTheme() === "dark" ? "light" : "dark");
  render();
});

// ---------- 9. Other changes ----------

function finishTask(id) {
  const task = findTask(id);
  const undo = completeTask(id);
  const next = task.repeat && task.dueDate ? getNextDate(task.dueDate, task.repeat) : null;
  showToast(next ? `Done. Next: ${describeDate(next)}` : `Completed "${task.text}"`, undo);
}

document.addEventListener("change", (event) => {
  const input = event.target;

  if (input.dataset.toggle) {
    if (input.checked) {
      finishTask(input.dataset.toggle);
    } else {
      reopenTask(input.dataset.toggle);
      hideToast(); // its Undo would no longer make sense
    }
  }
  if (input.id === "focus-task") {
    timer.taskId = input.value;
    render();
  }
  if (input.dataset.move) moveTask(input.dataset.move, input.value);
  if (input.id === "board-list") {
    history.replaceState(null, "", `#board/${encodeURIComponent(input.value)}`);
    render();
  }
  if (input.name === "theme") setTheme(input.value);
  if (input.name === "palette") setPalette(input.value);
  if (input.id === "backup-file") openBackup(input);
});

sortSelect.addEventListener("change", () => {
  currentSort = sortSelect.value;
  writeStorage(SORT_KEY, currentSort);
  render();
});

const searchInput = document.querySelector("#search-input");

searchInput.addEventListener("input", () => {
  searchText = searchInput.value;
  render();
});

// ---------- 10. Keyboard ----------

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") setMenuOpen(false);

  const isTyping = event.target.matches("input:not([type=checkbox], [type=radio]), textarea, select");
  const hasModifier = event.ctrlKey || event.metaKey || event.altKey;
  if (isTyping || hasModifier || document.querySelector("dialog[open]")) return;

  if (event.key === "/") {
    event.preventDefault();
    setMenuOpen(false);
    searchInput.focus();
  }
  if (event.key.toLowerCase() === "n") {
    event.preventDefault();
    ACTIONS["new-task"]();
  }
});

// ---------- 11. Changes from outside this page ----------

// The address changed, so another page was chosen.
window.addEventListener("hashchange", () => {
  searchText = "";
  searchInput.value = "";
  quickAddError.textContent = "";
  render();
  window.scrollTo(0, 0);
  focusTitle();
});

// Another tab changed something, so two open tabs do not overwrite each other.
window.addEventListener("storage", () => {
  tasks = loadTasks();
  lists = loadLists();
  currentSort = loadSort();
  habits = loadHabits();
  focusLog = loadFocusLog();
  themeChoice = loadTheme();
  palette = loadPalette();
  showTheme();
  render();
});

// "Today" is different after midnight, so redraw when the user comes back.
let lastDrawnDay = getToday();

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || lastDrawnDay === getToday()) return;
  lastDrawnDay = getToday();
  render();
});

// ---------- 12. Start the app ----------

if (isFirstVisit()) addSamples();
else render();
