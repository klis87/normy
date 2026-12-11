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

const isPlainObject = (value: unknown): value is DataObject => {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/**
 * Denormalizes `data` like `denormalize`, but returns `previous` (a query's
 * current data, at the same place) wherever the result would equal it. Parts
 * of a query that an update leaves unchanged then keep their references, and
 * need no new objects.
 */
export const denormalizeReusing = (
  data: Data,
  normalizedData: { [key: string]: Data },
  usedKeys: UsedKeys,
  previous: unknown,
  path = '',
): Data => {
  if (typeof data === 'string' && data.startsWith('@@')) {
    return denormalizeReusing(
      normalizedData[data],
      normalizedData,
      usedKeys,
      previous,
      path,
    );
  }
  if (Array.isArray(data)) {
    if (!Array.isArray(previous) || previous.length !== data.length) {
      return denormalize(data, normalizedData, usedKeys, path);
    }
    // undefined while every element so far equals `previous`'s
    let result: Data[] | undefined;
    data.forEach((item: Data, i: number) => {
      const value = denormalizeReusing(
        item,
        normalizedData,
        usedKeys,
        previous[i],
        path,
      );
      if (result === undefined && value !== previous[i]) {
        result = previous.slice(0, i) as Data[];
      }
      result?.push(value);
    });
    return (result ?? previous) as Data;
  }
  if (data instanceof Date) {
    return previous instanceof Date && previous.getTime() === data.getTime()
      ? previous
      : data;
  }
  if (data !== null && typeof data === 'object') {
    // Only a plain object can equal what `denormalize` makes: anything else,
    // e.g. an array, a Date or a class instance, is denormalized in full
    if (!isPlainObject(previous)) {
      return denormalize(data, normalizedData, usedKeys, path);
    }
    const previousObject = previous;
    const usedKeySet = usedKeys[path]
      ? getUsedKeySet(usedKeys[path])
      : undefined;
    const keys = Object.keys(data).filter(
      k => usedKeySet === undefined || usedKeySet.has(k),
    );
    // undefined while every field so far equals `previous`'s
    let result: DataObject | undefined =
      keys.length === Object.keys(previousObject).length ? undefined : {};
    keys.forEach((key, j) => {
      const hasKey = Object.prototype.hasOwnProperty.call(previousObject, key);
      const value = denormalizeReusing(
        data[key],
        normalizedData,
        usedKeys,
        hasKey ? previousObject[key] : undefined,
        `${path}.${key}`,
      );
      if (result === undefined && (!hasKey || value !== previousObject[key])) {
        result = {};
        for (const earlierKey of keys.slice(0, j)) {
          result[earlierKey] = previousObject[earlierKey];
        }
      }
      if (result !== undefined) {
        result[key] = value;
      }
    });
    return result ?? previousObject;
  }
  return data;
};
