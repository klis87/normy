import { MutationObserver, QueryClient } from '@tanstack/query-core';

import { createQueryNormalizer } from './create-query-normalizer';

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

describe('createQueryNormalizer', () => {
  it('has correct default state', () => {
    const normalizer = createQueryNormalizer(new QueryClient());

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {},
      dependentQueries: {},
      objects: {},
      queriesWithArrays: {},
    });
  });

  it('updates normalizedData after a successful query', async () => {
    const client = new QueryClient();
    const normalizer = createQueryNormalizer(client);
    normalizer.subscribe();

    await client.prefetchQuery({
      queryKey: ['book'],
      queryFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name',
        }),
    });

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {
        '["book"]': {
          data: '@@1',
          dependencies: ['@@1'],
          usedKeys: {
            '': ['id', 'name'],
          },
          arrayTypes: [],
        },
      },
      dependentQueries: {
        '@@1': ['["book"]'],
      },
      objects: {
        '@@1': {
          id: '1',
          name: 'Name',
        },
      },
      queriesWithArrays: {},
    });
  });

  it('does not update normalizedData after a successful query when global normalize option is false', async () => {
    const client = new QueryClient();
    const normalizer = createQueryNormalizer(client, { normalize: false });
    normalizer.subscribe();

    await client.prefetchQuery({
      queryKey: ['book'],
      queryFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name',
        }),
    });

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {},
      dependentQueries: {},
      objects: {},
      queriesWithArrays: {},
    });
  });

  it('does not update normalizedData after a successful query when query normalize option is false', async () => {
    const client = new QueryClient();
    const normalizer = createQueryNormalizer(client);
    normalizer.subscribe();

    await client.prefetchQuery({
      queryKey: ['book'],
      queryFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name',
        }),
      meta: {
        normalize: false,
      },
    });

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {},
      dependentQueries: {},
      objects: {},
      queriesWithArrays: {},
    });
  });

  it('updates normalizedData after a successful query when global normalize is false but query explicitly true', async () => {
    const client = new QueryClient();
    const normalizer = createQueryNormalizer(client, { normalize: false });
    normalizer.subscribe();

    await client.prefetchQuery({
      queryKey: ['book'],
      queryFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name',
        }),
      meta: { normalize: true },
    });

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {
        '["book"]': {
          data: '@@1',
          dependencies: ['@@1'],
          usedKeys: {
            '': ['id', 'name'],
          },
          arrayTypes: [],
        },
      },
      dependentQueries: {
        '@@1': ['["book"]'],
      },
      objects: {
        '@@1': {
          id: '1',
          name: 'Name',
        },
      },
      queriesWithArrays: {},
    });
  });

  it('clears query', async () => {
    const client = new QueryClient();
    const normalizer = createQueryNormalizer(client);
    normalizer.subscribe();

    await client.prefetchQuery({
      queryKey: ['book'],
      queryFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name',
        }),
      gcTime: 10,
    });

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {
        '["book"]': {
          data: '@@1',
          dependencies: ['@@1'],
          usedKeys: {
            '': ['id', 'name'],
          },
          arrayTypes: [],
        },
      },
      dependentQueries: {
        '@@1': ['["book"]'],
      },
      objects: {
        '@@1': {
          id: '1',
          name: 'Name',
        },
      },
      queriesWithArrays: {},
    });

    await sleep(10);

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {},
      dependentQueries: {},
      objects: {},
      queriesWithArrays: {},
    });
  });

  it('updates normalizedData after a successful mutation', async () => {
    const client = new QueryClient();
    const normalizer = createQueryNormalizer(client);
    normalizer.subscribe();

    await client.prefetchQuery({
      queryKey: ['book'],
      queryFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name',
        }),
    });

    const mutationObserver = new MutationObserver(client, {
      mutationFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name updated',
        }),
    });

    await mutationObserver.mutate();

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {
        '["book"]': {
          data: '@@1',
          dependencies: ['@@1'],
          usedKeys: {
            '': ['id', 'name'],
          },
          arrayTypes: [],
        },
      },
      dependentQueries: {
        '@@1': ['["book"]'],
      },
      objects: {
        '@@1': {
          id: '1',
          name: 'Name updated',
        },
      },
      queriesWithArrays: {},
    });
  });

  it('does not update normalizedData after a successful mutation with meta normalize as false', async () => {
    const client = new QueryClient();
    const normalizer = createQueryNormalizer(client);
    normalizer.subscribe();

    await client.prefetchQuery({
      queryKey: ['book'],
      queryFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name',
        }),
    });

    const mutationObserver = new MutationObserver(client, {
      mutationFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name updated',
        }),
      meta: {
        normalize: false,
      },
    });

    await mutationObserver.mutate();

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {
        '["book"]': {
          data: '@@1',
          dependencies: ['@@1'],
          usedKeys: {
            '': ['id', 'name'],
          },
          arrayTypes: [],
        },
      },
      dependentQueries: {
        '@@1': ['["book"]'],
      },
      objects: {
        '@@1': {
          id: '1',
          name: 'Name',
        },
      },
      queriesWithArrays: {},
    });
  });

  it('updates normalizedData after an optimistic update', async () => {
    const client = new QueryClient();
    const normalizer = createQueryNormalizer(client);
    normalizer.subscribe();

    await client.prefetchQuery({
      queryKey: ['book'],
      queryFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name',
        }),
    });

    const mutationObserver = new MutationObserver(client, {
      mutationFn: () => Promise.resolve(null),
      onMutate: () => ({
        optimisticData: {
          id: '1',
          name: 'Name updated',
        },
      }),
    });

    await mutationObserver.mutate();

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {
        '["book"]': {
          data: '@@1',
          dependencies: ['@@1'],
          usedKeys: {
            '': ['id', 'name'],
          },
          arrayTypes: [],
        },
      },
      dependentQueries: {
        '@@1': ['["book"]'],
      },
      objects: {
        '@@1': {
          id: '1',
          name: 'Name updated',
        },
      },
      queriesWithArrays: {},
    });
  });

  it('reverts normalizedData after error of an optimistic update', async () => {
    const client = new QueryClient();
    const normalizer = createQueryNormalizer(client);
    normalizer.subscribe();

    await client.prefetchQuery({
      queryKey: ['book'],
      queryFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name',
        }),
    });

    const mutationObserver = new MutationObserver(client, {
      mutationFn: async () => {
        await sleep(100);
        return Promise.reject({ error: true });
      },
      onMutate: () => ({
        optimisticData: {
          id: '1',
          name: 'Name updated',
        },
        rollbackData: {
          id: '1',
          name: 'Name reverted',
        },
      }),
    });

    // eslint-disable-next-line @typescript-eslint/no-empty-function
    const mutation = mutationObserver.mutate().catch(() => {});

    await sleep(1);

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {
        '["book"]': {
          data: '@@1',
          dependencies: ['@@1'],
          usedKeys: {
            '': ['id', 'name'],
          },
          arrayTypes: [],
        },
      },
      dependentQueries: {
        '@@1': ['["book"]'],
      },
      objects: {
        '@@1': {
          id: '1',
          name: 'Name updated',
        },
      },
      queriesWithArrays: {},
    });

    await mutation;

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {
        '["book"]': {
          data: '@@1',
          dependencies: ['@@1'],
          usedKeys: {
            '': ['id', 'name'],
          },
          arrayTypes: [],
        },
      },
      dependentQueries: {
        '@@1': ['["book"]'],
      },
      objects: {
        '@@1': {
          id: '1',
          name: 'Name reverted',
        },
      },
      queriesWithArrays: {},
    });
  });

  it('reverts normalizedData after error of an optimistic update to automatic rollbackData', async () => {
    const client = new QueryClient();
    const normalizer = createQueryNormalizer(client);
    normalizer.subscribe();

    await client.prefetchQuery({
      queryKey: ['book'],
      queryFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name',
        }),
    });

    const mutationObserver = new MutationObserver(client, {
      mutationFn: async () => {
        await sleep(100);
        return Promise.reject({ error: true });
      },
      onMutate: () => ({
        optimisticData: {
          id: '1',
          name: 'Name updated',
        },
      }),
    });

    // eslint-disable-next-line @typescript-eslint/no-empty-function
    const mutation = mutationObserver.mutate().catch(() => {});

    await sleep(1);

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {
        '["book"]': {
          data: '@@1',
          dependencies: ['@@1'],
          usedKeys: {
            '': ['id', 'name'],
          },
          arrayTypes: [],
        },
      },
      dependentQueries: {
        '@@1': ['["book"]'],
      },
      objects: {
        '@@1': {
          id: '1',
          name: 'Name updated',
        },
      },
      queriesWithArrays: {},
    });

    await mutation;

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {
        '["book"]': {
          data: '@@1',
          dependencies: ['@@1'],
          usedKeys: {
            '': ['id', 'name'],
          },
          arrayTypes: [],
        },
      },
      dependentQueries: {
        '@@1': ['["book"]'],
      },
      objects: {
        '@@1': {
          id: '1',
          name: 'Name',
        },
      },
      queriesWithArrays: {},
    });
  });

  it('clears data and unsubscribes from updates', async () => {
    const client = new QueryClient();
    const normalizer = createQueryNormalizer(client);
    normalizer.subscribe();

    await client.prefetchQuery({
      queryKey: ['book'],
      queryFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name',
        }),
    });

    normalizer.clear();
    normalizer.unsubscribe();

    await client.prefetchQuery({
      queryKey: ['book'],
      queryFn: () =>
        Promise.resolve({
          id: '2',
          name: 'Name 2',
        }),
    });

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {},
      dependentQueries: {},
      objects: {},
      queriesWithArrays: {},
    });
  });

  it('updates queries and normalizedData after setNormalizedData', async () => {
    const client = new QueryClient();
    const normalizer = createQueryNormalizer(client);
    normalizer.subscribe();

    await client.prefetchQuery({
      queryKey: ['book'],
      queryFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name',
        }),
    });

    normalizer.setNormalizedData({
      id: '1',
      name: 'Name updated',
    });

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {
        '["book"]': {
          data: '@@1',
          dependencies: ['@@1'],
          usedKeys: {
            '': ['id', 'name'],
          },
          arrayTypes: [],
        },
      },
      dependentQueries: {
        '@@1': ['["book"]'],
      },
      objects: {
        '@@1': {
          id: '1',
          name: 'Name updated',
        },
      },
      queriesWithArrays: {},
    });

    expect(client.getQueryData(['book'])).toEqual({
      id: '1',
      name: 'Name updated',
    });
  });

  it('updates normalizedData after a successful query that loads data from initialData', async () => {
    const client = new QueryClient();
    const normalizer = createQueryNormalizer(client);
    normalizer.subscribe();

    await client.prefetchQuery({
      queryKey: ['book'],
      staleTime: 10_000,
      queryFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name',
        }),
      initialData: () => ({
        id: '1',
        name: 'Name',
      }),
    });

    expect(normalizer.getNormalizedData()).toEqual({
      queries: {
        '["book"]': {
          data: '@@1',
          dependencies: ['@@1'],
          usedKeys: {
            '': ['id', 'name'],
          },
          arrayTypes: [],
        },
      },
      dependentQueries: {
        '@@1': ['["book"]'],
      },
      objects: {
        '@@1': {
          id: '1',
          name: 'Name',
        },
      },
      queriesWithArrays: {},
    });
  });

  it('keeps relevant query state on queries after setNormalizedData', async () => {
    const client = new QueryClient();
    const normalizer = createQueryNormalizer(client);
    normalizer.subscribe();

    await client.prefetchQuery({
      queryKey: ['book'],
      queryFn: () =>
        Promise.resolve({
          id: '1',
          name: 'Name',
        }),
    });

    // Set error state on the query.
    await client.prefetchQuery({
      queryKey: ['book'],
      queryFn: () => {
        throw new Error('Failed to fetch');
      },
    });

    // Set isInvalidated on the query.
    await client.invalidateQueries({ queryKey: ['book'] });

    const state1 = client.getQueryCache().find({ queryKey: ['book'] })?.state;

    const dataUpdatedAt1 = state1?.dataUpdatedAt;
    const isInvalidated1 = state1?.isInvalidated;
    const error1 = state1?.error;
    const status1 = state1?.status;

    await sleep(1);

    normalizer.setNormalizedData({
      id: '1',
      name: 'Name updated',
    });

    const state2 = client.getQueryCache().find({ queryKey: ['book'] })?.state;

    const dataUpdatedAt2 = state2?.dataUpdatedAt;
    const isInvalidated2 = state2?.isInvalidated;
    const error2 = state2?.error;
    const status2 = state2?.status;

    expect(dataUpdatedAt1).toEqual(dataUpdatedAt2);
    expect(isInvalidated1).toEqual(isInvalidated2);
    expect(error1).toEqual(error2);
    expect(status1).toEqual(status2);
  });

  it("doesn't normalize again the data it writes for an update", async () => {
    const client = new QueryClient();
    const normalizer = createQueryNormalizer(client);
    normalizer.subscribe();
    await client.prefetchQuery({
      queryKey: ['books'],
      queryFn: () =>
        Promise.resolve([
          { id: '1', name: 'Name 1' },
          { id: '2', name: 'Name 2' },
        ]),
    });
    const { queries, dependentQueries } = normalizer.getNormalizedData();

    normalizer.setNormalizedData({ id: '1', name: 'Name 1 updated' });

    expect(client.getQueryData(['books'])).toEqual([
      { id: '1', name: 'Name 1 updated' },
      { id: '2', name: 'Name 2' },
    ]);
    // the query's normalized shape is kept, and the object updated
    expect(normalizer.getNormalizedData().queries).toBe(queries);
    expect(normalizer.getNormalizedData().dependentQueries).toBe(
      dependentQueries,
    );
    expect(normalizer.getObjectById('1')).toEqual({
      id: '1',
      name: 'Name 1 updated',
    });
  });
});
