// Generated data for the benchmarks: `size` projects, each embedding its tasks
// and comments, listed by three queries that hold the same objects in many
// places, as list views of an app often do.

const TASKS_PER_PROJECT = 3;
const COMMENTS_PER_PROJECT = 5;

const user = i => ({
  userId: `user-${i % 50}`,
  firstName: 'First',
  lastName: 'Last',
  email: `user${i % 50}@example.com`,
  role: 'member',
});

export const taskId = (p, t) => `task-${p}-${t}`;

/** Task `t` of project `p`, with `fields` overriding its own */
export const task = (p, t, fields = {}) => ({
  id: taskId(p, t),
  title: `Task ${t} of project ${p}`,
  description: 'A longer description of the task',
  status: { code: 'open', label: 'Open' },
  priority: 2,
  severity: 1,
  number: p * 10 + t,
  created: new Date('2026-01-01T00:00:00Z'),
  updated: new Date('2026-02-01T00:00:00Z'),
  createdBy: user(p),
  updatedBy: user(p + 1),
  assignee: user(p + 2),
  labels: ['a', 'b'],
  path: [
    { id: `area-${p % 20}`, name: 'Area' },
    { id: `group-${p % 60}`, name: 'Group' },
  ],
  estimate: 3,
  spent: 1,
  done: false,
  ...fields,
});

const comments = p =>
  Array.from({ length: COMMENTS_PER_PROJECT }, (_, c) => ({
    id: `comment-${p}-${c}`,
    text: 'A comment',
    created: new Date('2026-02-02T00:00:00Z'),
    author: user(c),
    // a projection of a task, under the task's id
    task: c < 2 ? { id: taskId(p, 0), title: `Task 0 of project ${p}` } : null,
  }));

/** Project `p`, with `changed` applied to its first task if it is project 0 */
const project = (p, changed) => ({
  projectId: `project-${p}`,
  owner: user(p),
  path: [{ id: `area-${p % 20}`, name: 'Area' }],
  tasks: Array.from({ length: TASKS_PER_PROJECT }, (_, t) => ({
    task: task(p, t, p === 0 && t === 0 ? changed : {}),
    marks: [{ type: 'follow-up', time: new Date('2026-02-03T00:00:00Z') }],
  })),
  comments: comments(p),
  settings: { a: 1, b: 2 },
});

const indexes = size => Array.from({ length: size }, (_, i) => i);

/**
 * The three list queries' data for `size` projects. `changed` is applied to
 * the first task of project 0 wherever it appears.
 */
export const lists = (size, changed = {}) => ({
  projects: indexes(size).map(i => project(i, changed)),
  tasks: indexes(size).flatMap(i =>
    Array.from({ length: TASKS_PER_PROJECT }, (_, t) => ({
      project: project(i, changed),
      task: task(i, t, i === 0 && t === 0 ? changed : {}),
    })),
  ),
  review: indexes(size)
    .filter(i => i % 2 === 0)
    .map(i => ({
      project: project(i, changed),
      task: task(i, 0, i === 0 ? changed : {}),
      missing: ['notes'],
    })),
});
