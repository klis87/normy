# Benchmarks

Times normy's normalization and updates on generated data, to compare changes
to their algorithms.

```sh
pnpm bench
```

builds `@normy/core` and `@normy/query-core`, runs every case at every size,
and prints a table:

```
case                              size  mean ms  median ms  min ms  max ms
core: normalize a list            100        40         40      35      45
core: normalize a list            1000      698        696     686     717
...
```

Each case runs in a process of its own: cases run one after another in the
same process measure each other's JIT and heap state.

## Options

Pass them after `pnpm bench`, or to `node benchmarks/index.mjs` once the
packages are built (`pnpm run build:commonjs` in each).

| Option              |                                                       |
| ------------------- | ----------------------------------------------------- |
| `--sizes <n,n,...>` | numbers of projects to generate (default: `100,1000`) |
| `--filter <text>`   | only the cases whose name includes `<text>`           |
| `--iterations <n>`  | timed runs of each case (default: 5)                  |
| `--warmup <n>`      | untimed runs before them (default: 1)                 |
| `--json <file>`     | also write the results to `<file>`, as JSON           |
| `--compare <file>`  | compare with results written earlier with `--json`    |

To compare a change with the code it changes:

```sh
git switch main-or-base-branch
pnpm bench --json base.json
git switch your-branch
pnpm bench --compare base.json
```

## Data

`size` projects, each embedding 3 tasks and 5 comments (2 of which embed a
projection of a task), listed by three queries that hold the same objects in
many places, as list views of an app often do:

- `projects`: every project
- `tasks`: every task, each with its whole project
- `review`: every other project's first task, with its project

## Cases

- **core: normalize a list**: `setQuery` of the `tasks` list, into an empty
  normalizer
- **core: find the queries to update**: `getQueriesToUpdate` for a changed
  field of a task that all three lists hold
- **query-core: fetch a list**: `fetchQuery` of the `tasks` list, into an
  empty query client
- **query-core: refetch a list**: `fetchQuery` of the `tasks` list again, with
  a changed field of one task
- **query-core: update an object**: `setNormalizedData` with a changed field
  of a task that all three lists hold

## JSON output

```json
{
  "version": 1,
  "commit": "<git commit of the run>",
  "node": "v20.9.0",
  "date": "2026-01-01T00:00:00.000Z",
  "iterations": 5,
  "warmup": 1,
  "results": [
    {
      "case": "core: normalize a list",
      "size": 100,
      "meanMs": 40.12,
      "medianMs": 39.87,
      "minMs": 35.4,
      "maxMs": 45.01,
      "samplesMs": [39.87, 35.4, 45.01, 40.2, 40.12]
    }
  ]
}
```
