# To-Do List

A responsive to-do list built with plain HTML, CSS and JavaScript. No installation, framework or server is needed.

## Features

- Add, edit, complete and delete tasks
- Optional due dates, with overdue tasks highlighted
- Optional high, medium or low priority
- Undo the last delete (for 8 seconds)
- Filter by All, Pending or Completed
- Search tasks by name
- Sort by order added, priority or due date
- Light and dark mode, following your device until you choose one
- Progress text and bar
- Automatic saving in the browser's local storage
- Works on phones and desktops, and with only a keyboard

## How to run

Open `index.html` in a modern browser.

## Keyboard

| Key | Action |
|---|---|
| Tab / Shift+Tab | Move between controls |
| Enter | Add a task, or save an edit |
| Space | Tick or untick a task |
| Escape | Cancel an edit |

## Project structure

```
todo-app/
│
├── index.html        Page structure
├── css/
│   └── style.css     Appearance and responsive layout
├── js/
│   ├── script.js     Data, saving and behaviour
│   └── theme.js      Light and dark mode
├── assets/
│   └── images/       For future images (empty)
└── README.md
```

## How it works

Every feature follows the same path:

```
User action -> change the state -> save tasks if they changed -> redraw the screen
```

The `tasks` array in `script.js` is the single source of truth. `render()` draws the screen from it.

## Limitations

- Tasks are stored in one browser on one device. They do not sync.
- Clearing the browser's site data deletes them.
- Saved tasks are not encrypted, so do not store passwords or other secrets.

## Ideas for version 2

Drag-and-drop ordering, repeating tasks, and categories.
