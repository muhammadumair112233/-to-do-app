// The board: tasks as cards in three columns. Cards move by dragging, or with
// the menu on each card, which also works on phones and with a keyboard.

const BOARD_COLUMNS = { todo: "To do", doing: "In progress", done: "Done" };
const BOARD_DONE_LIMIT = 10;

function getColumn(task) {
  if (task.completed) return "done";
  return task.doing ? "doing" : "todo";
}

function moveTask(id, column) {
  const task = findTask(id);
  if (!task || getColumn(task) === column) return;

  if (column === "done") {
    finishTask(id); // also makes the next copy of a repeating task
    return;
  }
  const { completed, completedAt, doing } = task;
  updateTask(id, { completed: false, completedAt: 0, doing: column === "doing" });
  showToast(`Moved to ${BOARD_COLUMNS[column]}`, () => updateTask(id, { completed, completedAt, doing }));
}

// ---------- Drawing ----------

function buildCard(task) {
  const column = getColumn(task);
  const select = el(
    "select",
    {
      className: "card__move",
      "aria-label": `Column for ${task.text}`,
      dataset: { move: task.id, focus: `move-${task.id}` },
    },
    ...Object.entries(BOARD_COLUMNS).map(([value, name]) => new Option(name, value))
  );
  select.value = column;

  return el(
    "li",
    {
      className: `card card--${task.priority || "none"}${task.completed ? " task--done" : ""}`,
      draggable: true,
      dataset: { id: task.id, card: task.id },
    },
    // Not a button, because Firefox cannot drag a card by a button.
    // The pencil below does the same for people who use a keyboard.
    el(
      "div",
      { className: "card__open", dataset: { action: "edit-task", id: task.id } },
      el("span", { className: "task__text" }, task.text),
      buildTaskInfo(task, true, false)
    ),
    el(
      "div",
      { className: "card__footer" },
      select,
      el(
        "button",
        {
          className: "icon-button",
          type: "button",
          "aria-label": `Edit: ${task.text}`,
          dataset: { action: "edit-task", id: task.id, focus: `open-${task.id}` },
        },
        icon("edit")
      )
    )
  );
}

function buildBoard({ detail: listId }) {
  const boardTasks = sortTasks(
    listId ? tasks.filter((task) => task.listId === listId) : tasks,
    "due"
  );
  const listSelect = el(
    "select",
    { className: "control", id: "board-list", dataset: { focus: "board-list" } },
    new Option("All lists", ""),
    ...lists.map((list) => new Option(list.name, list.id))
  );
  listSelect.value = listId;

  return [
    el("div", { className: "toolbar" }, el("label", { className: "inline-field" }, "Show", listSelect)),
    el(
      "div",
      { className: "board" },
      el(
        "div",
        { className: "board__columns" },
        ...Object.entries(BOARD_COLUMNS).map(([column, name]) => {
          let cards = boardTasks.filter((task) => getColumn(task) === column);
          const total = cards.length;
          if (column === "done") {
            cards = cards.sort((a, b) => b.completedAt - a.completedAt).slice(0, BOARD_DONE_LIMIT);
          }
          return el(
            "section",
            { className: "board__column", dataset: { column } },
            el(
              "div",
              { className: "section__header" },
              el("h2", { className: "section__title" }, name),
              el("span", { className: "section__count" }, String(total))
            ),
            cards.length > 0
              ? el("ul", { className: "board__cards", role: "list" }, ...cards.map(buildCard))
              : el("p", { className: "board__empty" }, "Drop a card here"),
            total > cards.length &&
              el("p", { className: "hint" }, `Showing the latest ${BOARD_DONE_LIMIT}`)
          );
        })
      )
    ),
  ];
}

// ---------- Dragging ----------

let draggedId = null;

// Marks the column under the mouse, or none.
function highlightColumn(column) {
  document.querySelectorAll(".board__column--over").forEach((other) => {
    if (other !== column) other.classList.remove("board__column--over");
  });
  if (column) column.classList.add("board__column--over");
}

document.addEventListener("dragstart", (event) => {
  const card = event.target.closest?.("[data-card]");
  if (!card) return;
  draggedId = card.dataset.card;
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData("text/plain", findTask(draggedId).text); // Firefox needs some data
});

document.addEventListener("dragover", (event) => {
  if (draggedId === null) return;
  const column = event.target.closest("[data-column]");
  highlightColumn(column);
  if (column) event.preventDefault(); // allows dropping here
});

document.addEventListener("drop", (event) => {
  const column = event.target.closest("[data-column]");
  if (draggedId === null || !column) return;
  event.preventDefault();
  moveTask(draggedId, column.dataset.column);
});

document.addEventListener("dragend", () => {
  draggedId = null;
  highlightColumn(null);
});
