import {
  addOrRemoveDependencies,
  addOrRemoveQueriesWithArrays,
} from './add-or-remove-dependencies';
import { defaultConfig } from './default-config';
import { denormalize, denormalizeReusing } from './denormalize';
import { getDependenciesDiff } from './get-dependencies-diff';
import { getId } from './get-id';
import {
  getQueriesDependentOnArrayOperations,
  getQueriesDependentOnMutation,
} from './get-queries-dependent-on-mutation';
import { mergeData } from './merge-data';
import { normalize } from './normalize';
import { Data, DataObject, NormalizedData, NormalizerConfig } from './types';
import { warning } from './warning';
import {
  getArrayOperationsToApply,
  applyArrayOperations,
} from './array-transformations';

const initialData: NormalizedData = {
  queries: {},
  objects: {},
  dependentQueries: {},
  queriesWithArrays: {},
};

const isMutationObjectDifferent = (
  mutationData: Data,
  normalizedData: Data,
): boolean => {
  if (Array.isArray(mutationData) && Array.isArray(normalizedData)) {
    if (mutationData.length !== normalizedData.length) {
      return true;
    }

    return mutationData.some((v, i) =>
      isMutationObjectDifferent(v, (normalizedData as Data[])[i]),
    );
  }

  if (mutationData instanceof Date && normalizedData instanceof Date) {
    return mutationData.getTime() !== normalizedData.getTime();
  }

  if (
    mutationData !== null &&
    typeof mutationData === 'object' &&
    normalizedData !== null &&
    typeof normalizedData === 'object'
  ) {
    return Object.entries(mutationData).some(
      ([key, value]) =>
        (normalizedData as DataObject)?.[key] !== undefined &&
        isMutationObjectDifferent(
          value as Data,
          (normalizedData as DataObject)[key],
        ),
    );
  }

  return mutationData !== normalizedData;
};

// Helpers of `updateQueries`

/**
 * The references (`@@` keys) to other objects within `data`, each with the
 * path it is at (as in used keys: arrays don't add to it), in order
 */
const getPlacedReferences = (
  data: Data,
  path = '',
  placed: string[] = [],
): string[] => {
  if (typeof data === 'string') {
    if (data.startsWith('@@')) {
      placed.push(`${path} ${data}`);
    }
  } else if (Array.isArray(data)) {
    (data as Data[]).forEach(item => getPlacedReferences(item, path, placed));
  } else if (
    data !== null &&
    typeof data === 'object' &&
    !(data instanceof Date)
  ) {
    Object.entries(data).forEach(([key, value]) =>
      getPlacedReferences(value, `${path}.${key}`, placed),
    );
  }
  return placed;
};

/**
 * Whether updating `storedObjects` with `updatedObjects` changes a reference
 * between objects, or the path it is at: either changes the objects that the
 * queries holding them depend on, or the used keys of their paths.
 */
const changesReferences = (
  updatedObjects: DataObject,
  storedObjects: { [objectId: string]: DataObject },
): boolean =>
  Object.keys(updatedObjects).some(objectKey => {
    const stored = storedObjects[objectKey];
    if (stored === undefined) {
      // no query holds it yet
      return false;
    }
    const updated = updatedObjects[objectKey] as DataObject;
    return Object.keys(updated).some(field => {
      if (!Object.prototype.hasOwnProperty.call(stored, field)) {
        return false;
      }
      const updatedReferences = getPlacedReferences(updated[field]);
      const storedReferences = getPlacedReferences(stored[field]);
      return (
        updatedReferences.length !== storedReferences.length ||
        updatedReferences.some((ref, i) => ref !== storedReferences[i])
      );
    });
  });

/**
 * `updatedObjects`, limited to the objects and fields `storedObjects` holds:
 * the store holds every field some query holds, and only those.
 */
const getStoredFields = (
  updatedObjects: DataObject,
  storedObjects: { [objectId: string]: DataObject },
): { [objectId: string]: DataObject } => {
  const storedFields: { [objectId: string]: DataObject } = {};
  Object.keys(updatedObjects).forEach(objectKey => {
    const stored = storedObjects[objectKey];
    if (stored === undefined) {
      return;
    }
    const updated = updatedObjects[objectKey] as DataObject;
    const fields: DataObject = {};
    Object.keys(updated).forEach(field => {
      if (Object.prototype.hasOwnProperty.call(stored, field)) {
        fields[field] = updated[field];
      }
    });
    storedFields[objectKey] = fields;
  });
  return storedFields;
};

export const createNormalizer = (
  normalizerConfig?: NormalizerConfig,
  initialNormalizedData?: NormalizedData,
) => {
  const config = { ...defaultConfig, ...normalizerConfig };

  let normalizedData: NormalizedData = initialNormalizedData ?? initialData;
  let currentDataReferences: Record<string, Data> = {};
  // The query `updateQueries` is writing, while the update leaves its
  // normalized shape unchanged: `setQuery` then only records its new data.
  let writingQueryKey: string | undefined;

  const setQuery = (queryKey: string, queryData: Data) => {
    if (queryKey === writingQueryKey) {
      if (config.structuralSharing) {
        currentDataReferences[queryKey] = queryData;
      }
      return;
    }

    if (config.structuralSharing) {
      if (currentDataReferences[queryKey] === queryData) {
        return;
      }

      currentDataReferences[queryKey] = queryData;
    }

    const [normalizedQueryData, normalizedObjectsData, usedKeys, arrayTypes] =
      normalize(queryData, queryKey, config);

    const { addedDependencies, removedDependencies } = getDependenciesDiff(
      normalizedData.queries[queryKey]
        ? normalizedData.queries[queryKey].dependencies
        : [],
      Object.keys(normalizedObjectsData),
    );

    const {
      addedDependencies: addedArrayTypes,
      removedDependencies: removedArrayTypes,
    } = getDependenciesDiff(
      normalizedData.queries[queryKey]
        ? normalizedData.queries[queryKey].arrayTypes
        : [],
      arrayTypes,
    );

    normalizedData = {
      queries: {
        ...normalizedData.queries,
        [queryKey]: {
          data: normalizedQueryData,
          usedKeys,
          arrayTypes,
          dependencies: Object.keys(normalizedObjectsData),
        },
      },
      ...addOrRemoveDependencies(
        normalizedData.dependentQueries,
        mergeData(normalizedData.objects, normalizedObjectsData),
        queryKey,
        addedDependencies,
        removedDependencies,
      ),
      ...addOrRemoveQueriesWithArrays(
        normalizedData.queriesWithArrays,
        queryKey,
        addedArrayTypes,
        removedArrayTypes,
      ),
    };

    warning(
      config.devLogging,
      'set query:',
      queryKey,
      '\nwith data:',
      queryData,
      '\nnormalizedData:',
      normalizedData,
    );
  };

  /**
   * Updates the queries holding the objects in `mutationData`: calls
   * `writeQuery` with each one's new data, as `getQueriesToUpdate` gives it,
   * to store it (e.g. in a query cache). `writeQuery` may call `setQuery` for
   * that query before it returns, e.g. from a query cache listener: when the
   * update leaves the query's normalized shape unchanged, that call doesn't
   * normalize the data again.
   */
  const updateQueries = (
    mutationData: Data,
    writeQuery: (queryKey: string, data: Data) => void,
  ) => {
    // eslint-disable-next-line no-use-before-define
    const { updatedObjects, queryUpdates } = getQueryUpdates(mutationData);
    // An update changes a query's shape (the objects it holds) through an
    // array operation, or by changing a reference between objects. With
    // `getArrayType`, it can also change the array types a query holds, as an
    // update can add arrays, or change what `getArrayType` classifies them by.
    // Otherwise it only changes objects' fields, which are stored here once,
    // rather than by normalizing every query's new data again.
    const keepsShape =
      config.getArrayType === defaultConfig.getArrayType &&
      !changesReferences(updatedObjects, normalizedData.objects);
    if (keepsShape) {
      normalizedData = {
        ...normalizedData,
        objects: mergeData(
          normalizedData.objects,
          getStoredFields(updatedObjects, normalizedData.objects),
        ),
      };
    }

    queryUpdates.forEach(({ queryKey, data, hasArrayOperations }) => {
      const outerWritingQueryKey = writingQueryKey;
      writingQueryKey =
        keepsShape && !hasArrayOperations ? queryKey : undefined;
      try {
        writeQuery(queryKey, data);
      } finally {
        writingQueryKey = outerWritingQueryKey;
      }
    });
  };

  const removeQuery = (queryKey: string) => {
    setQuery(queryKey, null);

    const queries = { ...normalizedData.queries };
    delete queries[queryKey];
    delete currentDataReferences[queryKey];

    normalizedData = {
      ...normalizedData,
      queries,
    };

    warning(
      config.devLogging,
      'removed query:',
      queryKey,
      '\nnormalizedData:',
      normalizedData,
    );
  };

  const filterMutationObjects = (
    mutationObjects: DataObject,
    normalizedDataObjects: DataObject,
  ) => {
    const differentObjects: DataObject = {};

    for (const key in mutationObjects) {
      if (
        isMutationObjectDifferent(
          mutationObjects[key],
          normalizedDataObjects[key],
        )
      ) {
        differentObjects[key] = mutationObjects[key];
      }
    }

    return differentObjects;
  };

  const getDependentQueries = (mutationData: Data) => {
    const [, normalizedObjectsData] = normalize(mutationData, '', config);

    return getQueriesDependentOnMutation(
      normalizedData.dependentQueries,
      Object.keys(normalizedObjectsData),
    );
  };

  const getDependentQueriesByIds = (ids: ReadonlyArray<string>) =>
    getQueriesDependentOnMutation(
      normalizedData.dependentQueries,
      ids.map(getId),
    );

  const getQueryFragment = <T extends Data>(
    fragment: Data,
    exampleObject?: T,
  ): T | undefined => {
    let usedKeys = {};

    if (exampleObject) {
      const [, , keys] = normalize(exampleObject, '', config);
      usedKeys = keys;
    }

    try {
      const response = denormalize(fragment, normalizedData.objects, usedKeys);
      return response as T;
    } catch (error) {
      if (error instanceof RangeError) {
        warning(
          true,
          'Recursive dependency detected. Pass example object as second argument.',
        );

        return undefined;
      }

      throw error;
    }
  };

  const getObjectById = <T extends Data>(
    id: string,
    exampleObject?: T,
  ): T | undefined => getQueryFragment(`@@${id}`, exampleObject);

  const getCurrentData = <T extends Data>(newData: T): T | undefined => {
    const [fragment] = normalize(newData, '', config);

    return getQueryFragment(fragment, newData);
  };

  // `getQueriesToUpdate`, also giving the objects the update changes, and
  // whether each query's update has array operations
  const getQueryUpdates = (mutationData: Data) => {
    const [, normalizedObjectsData] = normalize(mutationData, '', config);

    const updatedObjects = filterMutationObjects(
      normalizedObjectsData,
      normalizedData.objects,
    );

    const normalizedDataWithMutation = mergeData(
      normalizedData.objects,
      updatedObjects,
    );

    const arrayOperations = getArrayOperationsToApply(mutationData, config);
    const arrayOperationTypes = Array.from(
      new Set(arrayOperations.map(operation => operation.arrayType)),
    );

    const foundQueriesWithArrayOperations =
      getQueriesDependentOnArrayOperations(
        normalizedData.queriesWithArrays,
        arrayOperationTypes,
      );

    const foundQueries = getQueriesDependentOnMutation(
      normalizedData.dependentQueries,
      Object.keys(updatedObjects),
    );

    const queriesWithOnlyMutation = foundQueries.filter(
      query => !foundQueriesWithArrayOperations.includes(query),
    );

    const queryUpdates = [
      ...queriesWithOnlyMutation.map(queryKey => ({
        queryKey,
        hasArrayOperations: false,
        data: denormalizeReusing(
          normalizedData.queries[queryKey].data,
          normalizedDataWithMutation,
          normalizedData.queries[queryKey].usedKeys,
          currentDataReferences[queryKey],
        ),
      })),
      ...foundQueriesWithArrayOperations.map(queryKey => ({
        queryKey,
        hasArrayOperations: true,
        data: applyArrayOperations(
          denormalize(
            normalizedData.queries[queryKey].data,
            normalizedDataWithMutation,
            normalizedData.queries[queryKey].usedKeys,
          ),
          queryKey,
          arrayOperations,
          config,
          getObjectById,
        ),
      })),
    ];

    return { updatedObjects, queryUpdates };
  };

  const getQueriesToUpdate = (mutationData: Data) =>
    getQueryUpdates(mutationData).queryUpdates.map(({ queryKey, data }) => ({
      queryKey,
      data,
    }));

  return {
    getNormalizedData: () => normalizedData,
    clearNormalizedData: () => {
      normalizedData = initialData;
      currentDataReferences = {};
    },
    setQuery,
    updateQueries,
    removeQuery,
    getQueriesToUpdate,
    getObjectById,
    getQueryFragment,
    getDependentQueries,
    getDependentQueriesByIds,
    getCurrentData,
    log: (...messages: unknown[]) => {
      warning(config.devLogging, ...messages);
    },
  };
};
