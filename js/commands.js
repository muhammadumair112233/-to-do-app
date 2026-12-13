// The command window (Ctrl+K): find any page, list, task or action by typing.

const COMMAND_LIMIT = 8;

const commandDialog = document.querySelector("#command-dialog");
const commandInput = document.querySelector("#command-input");
const commandList = document.querySelector("#command-list");

let shownCommands = [];
let currentCommand = 0; // the position of the highlighted command

function getCommands() {
  const goTo = (address) => () => {
    location.hash = address;
  };
  const otherTheme = getTheme() === "dark" ? "light" : "dark";

  return [
    ...Object.entries(PAGES)
      .filter(([, page]) => page.title)
      .map(([name, page]) => ({ name: page.title, type: "Page", icon: page.icon, run: goTo(`#${name}`) })),
    { name: "New task", type: "Action", icon: "plus", run: ACTIONS["new-task"] },
    { name: "New list", type: "Action", icon: "plus", run: ACTIONS["new-list"] },
    {
      name: `Switch to ${otherTheme} mode`,
      type: "Action",
      icon: "theme",
      run: () => {
        setTheme(otherTheme);
        render();
      },
    },
    {
      name: isTimerRunning() ? "Pause focus timer" : "Start focus timer",
      type: "Action",
      icon: "focus",
      run: () => {
        ACTIONS["timer-toggle"]();
        location.hash = "#focus";
      },
    },
    { name: "Save backup", type: "Action", icon: "settings", run: saveBackup },
    ...lists.map((list) => ({
      name: list.name,
      type: "List",
      icon: "all",
      run: goTo(`#list/${encodeURIComponent(list.id)}`),
    })),
    ...getTags().map((tag) => ({
      name: `@${tag}`,
      type: "Tag",
      icon: "tag",
      run: goTo(`#tag/${encodeURIComponent(tag)}`),
    })),
    ...Object.entries(PALETTES).map(([id, palette]) => ({
      name: `${palette.name} colours`,
      type: "Colour theme",
      icon: "theme",
      run: () => {
        setPalette(id);
        render();
      },
    })),
    ...tasks
      .filter((task) => !task.completed)
      .map((task) => ({ name: task.text, type: "Task", icon: "edit", run: () => openTaskDialog(task.id) })),
  ];
}

// Every typed word must appear in the name or the type, in any order.
function findCommands(query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = getCommands()
    .filter(({ name, type }) => {
      const text = `${name} ${type}`.toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .slice(0, COMMAND_LIMIT);

  if (words.length > 0) {
    found.push({
      name: `Add "${query.trim()}"`,
      type: "New task",
      icon: "plus",
      run: () => addFromQuickAdd(query.trim()),
    });
  }
  return found;
}

function renderCommands() {
  shownCommands = findCommands(commandInput.value);
  currentCommand = 0;
  commandList.replaceChildren(
    ...shownCommands.map((command, index) =>
      el(
        "li",
        { className: "command", id: `command-${index}`, role: "option", dataset: { command: index } },
        icon(command.icon),
        el("span", { className: "command__name" }, command.name),
        el("span", { className: "command__type" }, command.type)
      )
    )
  );
  highlightCommand(0);
}

function highlightCommand(index) {
  // Going past the end starts again from the other side.
  currentCommand = (index + shownCommands.length) % shownCommands.length;
  [...commandList.children].forEach((item, position) => {
    item.setAttribute("aria-selected", String(position === currentCommand));
  });
  // Focus stays in the input, and this tells screen readers which command is chosen.
  commandInput.setAttribute("aria-activedescendant", `command-${currentCommand}`);
  commandList.children[currentCommand].scrollIntoView({ block: "nearest" });
}

function runCommand(index) {
  const command = shownCommands[index];
  closeDialogWithoutFocus(commandDialog);
  command.run();
}

function openCommands() {
  setMenuOpen(false);
  commandInput.value = "";
  openDialog(commandDialog);
  renderCommands();
  commandInput.focus();
}

commandInput.addEventListener("input", renderCommands);

commandInput.addEventListener("keydown", (event) => {
  if (event.isComposing) return;
  const keys = {
    ArrowDown: () => highlightCommand(currentCommand + 1),
    ArrowUp: () => highlightCommand(currentCommand - 1),
    Enter: () => runCommand(currentCommand),
  };
  if (!Object.hasOwn(keys, event.key)) return;
  event.preventDefault();
  keys[event.key]();
});

commandList.addEventListener("click", (event) => {
  const item = event.target.closest("[data-command]");
  if (item) runCommand(Number(item.dataset.command));
});

// A click outside the window closes it.
commandDialog.addEventListener("click", (event) => {
  if (event.target === commandDialog) commandDialog.close();
});

document.addEventListener("keydown", (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== "k") return;
  event.preventDefault();
  if (!document.querySelector("dialog[open]")) openCommands();
});
