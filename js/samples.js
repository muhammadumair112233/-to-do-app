// Example tasks, so the app shows what it can do on the first visit.
// Dates are counted from today, so the examples never look old.

// Each line: text, days from today (null means no date), list, and any extra values.
const SAMPLE_PENDING = [
  ["Send the project report", -1, "work", { priority: "high", notes: "Use the new template.", steps: ["Check the numbers*", "Write the summary*", "Export as PDF"] }],
  ["Return library books", -2, "personal", { priority: "low" }],
  ["Call the bank about the new card", 0, "personal", { priority: "high" }],
  ["Review the website design", 0, "work", { priority: "medium", steps: ["Home page*", "Contact page", "Phone layout"] }],
  ["30 minute walk", 0, "health", { repeat: "daily" }],
  ["Practise JavaScript arrays", 0, "study", { repeat: "weekdays", notes: "map, filter and sort" }],
  ["Prepare slides for the team meeting", 1, "work", { priority: "high", steps: ["Collect pictures", "Write the text", "Practise once"] }],
  ["Pay the electricity bill", 1, "personal", { priority: "medium", repeat: "monthly" }],
  ["Team meeting", 2, "work", { repeat: "weekly" }],
  ["Dentist appointment", 3, "health", { priority: "medium", notes: "Bring the old X-rays." }],
  ["Finish the CSS course", 4, "study", { steps: ["Flexbox*", "Grid*", "Animations"] }],
  ["Dinner with the family", 5, "personal", {}],
  ["Submit the assignment", 7, "study", { priority: "high" }],
  ["Plan the weekend trip", 9, "personal", { priority: "low", steps: ["Choose a place", "Book the tickets", "Pack"] }],
  ["Renew the website address", 14, "work", { priority: "medium" }],
  ["Milk, bread and eggs", null, "shopping", { priority: "medium" }],
  ["New desk lamp", null, "shopping", { priority: "low" }],
  ["Read a book about design", null, "study", {}],
];

// Finished tasks: text, how many days ago, and list.
const SAMPLE_DONE = [
  ["Reply to client emails", 0, "work"],
  ["Morning stretch", 0, "health"],
  ["Book train tickets", 1, "personal"],
  ["Fix the contact form", 1, "work"],
  ["Watch the lesson about functions", 1, "study"],
  ["Buy a birthday card", 2, "shopping"],
  ["Update the project plan", 2, "work"],
  ["Clean the kitchen", 3, "personal"],
  ["Swim for 30 minutes", 4, "health"],
  ["Write the meeting notes", 4, "work"],
  ["Learn about HTML forms", 4, "study"],
  ["Back up the laptop", 4, "personal"],
  ["Order printer paper", 6, "shopping"],
  ["Call grandmother", 7, "personal"],
  ["Publish the blog post", 8, "work"],
  ["Finish the Git lesson", 8, "study"],
  ["Book the dentist", 10, "health"],
  ["Pay the phone bill", 11, "personal"],
  ["Plan the next sprint", 11, "work"],
  ["Buy running shoes", 13, "shopping"],
];

function createSampleTasks() {
  const today = getToday();
  const pending = SAMPLE_PENDING.map(([text, days, listId, { steps = [], ...extra }]) => ({
    ...extra,
    text,
    listId,
    dueDate: days === null ? "" : addDays(today, days),
    // A star at the end marks a finished step.
    steps: steps.map((step) => ({ text: step.replace("*", ""), done: step.endsWith("*") })),
  }));
  const done = SAMPLE_DONE.map(([text, daysAgo, listId]) => ({
    text,
    listId,
    completed: true,
    completedAt: toDate(addDays(today, -daysAgo)).getTime(),
  }));

  return [...pending, ...done].map((task) =>
    cleanTask({ ...task, id: createId(), createdAt: Date.now(), sample: true })
  );
}

// Returns an "undo" function, like the other changes in data.js.
function addSampleTasks() {
  const samples = createSampleTasks();
  const missingLists = STARTER_LISTS.filter((list) => !findList(list.id));

  lists = [...lists, ...missingLists];
  tasks = [...tasks, ...samples];
  saveAndRender();

  return () => {
    const ids = new Set(samples.map((task) => task.id));
    lists = lists.filter((list) => !missingLists.includes(list));
    removeTasks((task) => ids.has(task.id));
  };
}

function removeSampleTasks() {
  return removeTasks((task) => task.sample);
}

// True only when this browser has never saved any tasks.
function isFirstVisit() {
  try {
    return localStorage.getItem(TASKS_KEY) === null;
  } catch (error) {
    return false;
  }
}
