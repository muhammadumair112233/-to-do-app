# To-Do List

A responsive to-do app built with plain HTML, CSS and JavaScript. No installation, framework or server is needed.

**Live app:** https://muhammadumair112233.github.io/-to-do-app/

## Features

- **Home:** today's progress, the next 7 days, overdue and upcoming tasks, and progress for each list
- **Today, Upcoming, Calendar, Important and All tasks** pages
- **Board** with To do, In progress and Done columns, and cards you can drag
- **Habits** to tick each day, with the number of days in a row
- **Command window** (Ctrl+K) to find any page, task or action
- **Lists** with your own names and colours, and **tags** such as `@phone`
- **Six colour themes,** each with a light and a dark version
- **Tasks** with notes, steps, due date, priority and repeat (daily, Monday to Friday, weekly or monthly)
- **Faster typing:** `Pay rent tomorrow !high #personal @quick` sets the date, priority, list and tag for you
- **Focus timer:** 25 minutes of work, then a break
- **Progress page:** completed tasks for 14 days, your streak and your focus time
- Sample tasks and habits on the first visit, which you can remove with one click
- Move all overdue tasks to today, and duplicate a task
- Search, filter (all, pending, completed) and sort (order added, priority, due date)
- Undo for deleting and completing
- Light and dark mode, following your device until you choose one
- Automatic saving in the browser, with backup and restore files
- Works on phones and desktops, and with only a keyboard

## How to run

Open `index.html` in a modern browser.

## Keyboard shortcuts

| Key | Action |
|---|---|
| Ctrl+K | Find any page, task or action |
| N | New task |
| / | Search |
| Enter | Add or save |
| Space | Tick or untick a task |
| Escape | Close a window or the menu |

## Project structure

```
todo-app/
│
├── index.html        Page structure and icons
├── css/
│   ├── style.css     Layout and responsive design
│   └── themes.css    The six colour themes
├── js/
│   ├── theme.js      Light and dark mode, and colour themes
│   ├── data.js       Tasks and lists: saving, loading and changing them
│   ├── samples.js    Example tasks and habits
│   ├── focus.js      Focus timer
│   ├── habits.js     Habits
│   ├── board.js      Board and dragging
│   ├── commands.js   Command window
│   ├── views.js      Draws each page from the data
│   └── script.js     Reacts to clicks, typing and the keyboard
├── assets/
│   └── images/
│       └── favicon.svg
└── README.md
```

## How it works

Every feature follows the same path:

```
User action (script.js) -> change the data and save it (data.js) -> redraw the screen (views.js)
```

The `tasks` and `lists` arrays in `data.js` are the single source of truth. The address decides the page, for example `#today` or `#list/work`, so the browser's Back button works.

## Limitations

- Tasks are stored in one browser on one device. They do not sync. Use Settings > Backup to move them.
- Clearing the browser's site data deletes them.
- Saved tasks and backup files are not encrypted, so do not store passwords or other secrets.
- There are no reminders or notifications.
- The focus timer stops if you close or reload the page.
