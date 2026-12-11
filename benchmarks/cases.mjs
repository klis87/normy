// The benchmark cases. Each `setup(size)` builds what a case needs, and
// returns `run(input)` (the timed part) and optionally `prepare()`, which
// makes each run's input outside of the timing.

import { createRequire } from 'node:module';

import { lists, taskId } from './data.mjs';

const requireCore = createRequire(
  new URL('../packages/normy/package.json', import.meta.url),
);
const requireQueryCore = createRequire(
  new URL('../packages/normy-query-core/package.json', import.meta.url),
);
const { createNormalizer } = requireCore('./lib/index.js');
const { createQueryNormalizer } = requireQueryCore('./lib/index.js');
const { QueryClient } = requireQueryCore('@tanstack/query-core');

/** A function returning true and false in turn */
const alternating = () => {
  let value = false;
  return () => {
    value = !value;
    return value;
  };
};

const fetchLists = async (client, size) => {
  for (const [key, data] of Object.entries(lists(size))) {
    await client.fetchQuery({
      queryKey: [key],
      queryFn: () => Promise.resolve(data),
    });
  }
};

const createClient = () => {
  const client = new QueryClient();
  const normalizer = createQueryNormalizer(client);
  normalizer.subscribe();
  return { client, normalizer };
};

export const cases = [
  {
    name: 'core: normalize a list',
    description: "setQuery of the tasks list's data, into an empty normalizer",
    setup: size => ({
      prepare: () => lists(size).tasks,
      run: tasks => createNormalizer().setQuery('tasks', tasks),
    }),
  },
  {
    name: 'core: find the queries to update',
    description:
      'getQueriesToUpdate for a changed field of a task that all three lists hold',
    setup: size => {
      const normalizer = createNormalizer();
      for (const [key, data] of Object.entries(lists(size))) {
        normalizer.setQuery(key, data);
      }
      // getQueriesToUpdate doesn't store the change, so each run needs a value
      // that differs from the stored one
      let run = 0;
      return {
        run: () => {
          run++;
          return normalizer.getQueriesToUpdate({
            id: taskId(0, 0),
            title: `Updated title ${run}`,
          });
        },
      };
    },
  },
  {
    name: 'query-core: fetch a list',
    description: 'fetchQuery of the tasks list, into an empty query client',
    setup: size => ({
      prepare: () => ({ ...createClient(), tasks: lists(size).tasks }),
      run: ({ client, tasks }) =>
        client.fetchQuery({
          queryKey: ['tasks'],
          queryFn: () => Promise.resolve(tasks),
        }),
    }),
  },
  {
    name: 'query-core: refetch a list',
    description:
      'fetchQuery of the tasks list again, with a changed field of one task',
    setup: async size => {
      const { client } = createClient();
      await fetchLists(client, size);
      const done = alternating();
      return {
        prepare: () => lists(size, { done: done() }).tasks,
        run: tasks =>
          client.fetchQuery({
            queryKey: ['tasks'],
            queryFn: () => Promise.resolve(tasks),
            staleTime: 0,
          }),
      };
    },
  },
  {
    name: 'query-core: update an object',
    description:
      'setNormalizedData with a changed field of a task that all three lists hold',
    setup: async size => {
      const { client, normalizer } = createClient();
      await fetchLists(client, size);
      const done = alternating();
      return {
        run: () =>
          normalizer.setNormalizedData({ id: taskId(0, 0), done: done() }),
      };
    },
  },
];
