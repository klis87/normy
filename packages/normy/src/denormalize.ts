import { Data, DataObject, DataPrimitiveArray, UsedKeys } from './types';

// Sets of the used keys of a path, to look fields up in rather than searching
// the array of them for every field of every object
const usedKeySets = new WeakMap<ReadonlyArray<string>, ReadonlySet<string>>();

const getUsedKeySet = (keys: ReadonlyArray<string>): ReadonlySet<string> => {
  let set = usedKeySets.get(keys);
  if (set === undefined) {
    set = new Set(keys);
    usedKeySets.set(keys, set);
  }
  return set;
};

export const denormalize = (
  data: Data,
  normalizedData: { [key: string]: Data },
  usedKeys: UsedKeys,
  path = '',
): Data => {
  if (typeof data === 'string' && data.startsWith('@@')) {
    return denormalize(normalizedData[data], normalizedData, usedKeys, path);
  } else if (Array.isArray(data)) {
    return data.map(value =>
      denormalize(value, normalizedData, usedKeys, path),
    ) as DataPrimitiveArray | DataObject[];
  } else if (
    data !== null &&
    typeof data === 'object' &&
    !(data instanceof Date)
  ) {
    const usedKeySet = usedKeys[path]
      ? getUsedKeySet(usedKeys[path])
      : undefined;
    const objectEntries = usedKeySet
      ? Object.entries(data).filter(([k]) => usedKeySet.has(k))
      : Object.entries(data);

    return objectEntries.reduce((prev, [k, v]) => {
      prev[k] = denormalize(v, normalizedData, usedKeys, `${path}.${k}`);

      return prev;
    }, {} as DataObject);
  }

  return data;
};
