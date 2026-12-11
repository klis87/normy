// Runs normy's benchmarks: every case at every size, each in a process of its
// own, and prints a table of their timings. See README.md for the options.

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { cases } from './cases.mjs';

const usage = `Usage: node benchmarks/index.mjs [options]

  --sizes <n,n,...>   numbers of projects to generate (default: 100,1000)
  --filter <text>     only the cases whose name includes <text>
  --iterations <n>    timed runs of each case (default: 5)
  --warmup <n>        untimed runs before them (default: 1)
  --json <file>       also write the results to <file>, as JSON
  --compare <file>    compare with results written earlier with --json
`;

const parseArgs = argv => {
  const options = {
    sizes: [100, 1000],
    filter: undefined,
    iterations: 5,
    warmup: 1,
    json: undefined,
    compare: undefined,
  };
  for (let i = 0; i < argv.length; i++) {
    const value = argv[i + 1];
    switch (argv[i]) {
      case '--sizes':
        options.sizes = value.split(',').map(Number);
        break;
      case '--filter':
        options.filter = value;
        break;
      case '--iterations':
        options.iterations = Number(value);
        break;
      case '--warmup':
        options.warmup = Number(value);
        break;
      case '--json':
        options.json = value;
        break;
      case '--compare':
        options.compare = value;
        break;
      case '--help':
        process.stdout.write(usage);
        process.exit(0);
      // falls through
      default:
        throw new Error(`Unknown option "${argv[i]}"\n\n${usage}`);
    }
    i++;
  }
  if (
    options.sizes.some(size => !Number.isInteger(size) || size <= 0) ||
    !Number.isInteger(options.iterations) ||
    options.iterations <= 0 ||
    !Number.isInteger(options.warmup) ||
    options.warmup < 0
  ) {
    throw new Error(`Invalid option value\n\n${usage}`);
  }
  return options;
};

const stats = samples => {
  const sorted = [...samples].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const round = ms => Math.round(ms * 100) / 100;
  return {
    meanMs: round(samples.reduce((a, b) => a + b, 0) / samples.length),
    medianMs: round(
      sorted.length % 2
        ? sorted[middle]
        : (sorted[middle - 1] + sorted[middle]) / 2,
    ),
    minMs: round(sorted[0]),
    maxMs: round(sorted[sorted.length - 1]),
    samplesMs: samples.map(round),
  };
};

const commit = () => {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
    }).trim();
  } catch {
    return undefined;
  }
};

const formatMs = ms => (ms < 10 ? ms.toFixed(2) : ms.toFixed(0));

const printTable = rows => {
  const widths = rows[0].map((_, column) =>
    Math.max(...rows.map(row => row[column].length)),
  );
  for (const row of rows) {
    process.stdout.write(
      `${row
        .map((cell, column) =>
          column < 2
            ? cell.padEnd(widths[column])
            : cell.padStart(widths[column]),
        )
        .join('  ')}\n`,
    );
  }
};

const options = parseArgs(process.argv.slice(2));

for (const pkg of ['normy', 'normy-query-core']) {
  if (
    !existsSync(new URL(`../packages/${pkg}/lib/index.js`, import.meta.url))
  ) {
    throw new Error(
      `packages/${pkg} isn't built: run \`pnpm bench\`, or build it with \`pnpm run build:commonjs\``,
    );
  }
}

const baseline = options.compare
  ? JSON.parse(readFileSync(options.compare, 'utf8'))
  : undefined;
const baselineMean = (name, size) =>
  baseline?.results.find(r => r.case === name && r.size === size)?.meanMs;

const selected = cases.filter(
  c => options.filter === undefined || c.name.includes(options.filter),
);
const runCase = fileURLToPath(new URL('./run-case.mjs', import.meta.url));
const results = [];

for (const benchmark of selected) {
  for (const size of options.sizes) {
    const child = spawnSync(
      process.execPath,
      [
        '--expose-gc',
        runCase,
        benchmark.name,
        String(size),
        String(options.iterations),
        String(options.warmup),
      ],
      { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
    );
    if (child.status !== 0) {
      throw new Error(
        `"${benchmark.name}" at size ${size} failed:\n${child.stderr}`,
      );
    }
    const { samples } = JSON.parse(child.stdout.trim().split('\n').pop());
    const result = { case: benchmark.name, size, ...stats(samples) };
    results.push(result);
    process.stderr.write(
      `${benchmark.name} (${size}): ${formatMs(result.meanMs)}ms\n`,
    );
  }
}

const header = ['case', 'size', 'mean ms', 'median ms', 'min ms', 'max ms'];
if (baseline) {
  header.push('baseline mean ms', 'change');
}
printTable([
  header,
  ...results.map(r => {
    const row = [
      r.case,
      String(r.size),
      formatMs(r.meanMs),
      formatMs(r.medianMs),
      formatMs(r.minMs),
      formatMs(r.maxMs),
    ];
    if (baseline) {
      const base = baselineMean(r.case, r.size);
      row.push(
        base === undefined ? '-' : formatMs(base),
        base === undefined
          ? '-'
          : `${r.meanMs >= base ? '+' : ''}${(
              ((r.meanMs - base) / base) *
              100
            ).toFixed(0)}%`,
      );
    }
    return row;
  }),
]);

if (options.json) {
  writeFileSync(
    options.json,
    `${JSON.stringify(
      {
        version: 1,
        commit: commit(),
        node: process.version,
        date: new Date().toISOString(),
        iterations: options.iterations,
        warmup: options.warmup,
        results,
      },
      null,
      2,
    )}\n`,
  );
}
