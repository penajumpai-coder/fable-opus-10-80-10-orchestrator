// Demo project for the orchestrator's `npm run demo`.
// Intentionally imperfect: no tests, no CI, no lockfile, .env at the root —
// so the generated audit packet has real findings to show.
const express = require('express');
const app = express();
app.use(express.json());

const tasks = [];

app.get('/tasks', (req, res) => {
  res.json(tasks);
});

app.post('/tasks', (req, res) => {
  const task = { id: tasks.length + 1, title: req.body.title, done: false };
  tasks.push(task);
  res.status(201).json(task);
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`demo-taskboard-api on :${port}`));
