// Runs one benchmark case at one size, and prints its timings as a line of
// JSON. Run by index.mjs, in a process of its own, so that cases don't
// measure each other's JIT and heap state.

import { cases } from './cases.mjs';

const [name, sizeArg, iterationsArg, warmupArg] = process.argv.slice(2);
const size = Number(sizeArg);
const iterations = Number(iterationsArg);
const warmup = Number(warmupArg);

const benchmark = cases.find(c => c.name === name);
if (!benchmark) {
  throw new Error(`No benchmark case named "${name}"`);
}

const { prepare = () => undefined, run } = await benchmark.setup(size);

const measure = async () => {
  const input = prepare();
  // collected outside of the timing, when run with --expose-gc
  globalThis.gc?.();
  const start = performance.now();
  await run(input);
  return performance.now() - start;
};

for (let i = 0; i < warmup; i++) {
  await measure();
}
const samples = [];
for (let i = 0; i < iterations; i++) {
  samples.push(await measure());
}

process.stdout.write(`${JSON.stringify({ name, size, samples })}\n`);
// query clients keep timers running
process.exit(0);
