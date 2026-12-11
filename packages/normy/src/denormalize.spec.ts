import { denormalize, denormalizeReusing } from './denormalize';

describe('denormalize', () => {
  it('should not affect objects without any reference', () => {
    expect(denormalize({ key: 'value' }, {}, {})).toEqual({ key: 'value' });
    expect(denormalize('', {}, {})).toEqual('');
    expect(denormalize('x', {}, {})).toEqual('x');
    expect(denormalize(null, {}, {})).toEqual(null);
  });

  it('should handle reference in direct string', () => {
    expect(
      denormalize(
        '@@1',
        {
          '@@1': {
            id: '1',
            a: 'b',
            extra: 1,
          },
        },
        { '': ['id', 'a'] },
      ),
    ).toEqual({
      id: '1',
      a: 'b',
    });
  });

  it('should handle single reference in object', () => {
    expect(
      denormalize(
        { key: 'value', ref: '@@1' },
        { '@@1': { id: '1', a: 'b', extra: 1 } },
        { '.ref': ['id', 'a'] },
      ),
    ).toEqual({ key: 'value', ref: { id: '1', a: 'b' } });
  });

  it('should handle multiple references', () => {
    expect(
      denormalize(
        { key: 'value', ref: '@@1', nested: { k: 'v', anotherRef: '@@2' } },
        {
          '@@1': { id: '1', a: 'b', extra: 1 },
          '@@2': { id: '2', c: 'd', extra: 1 },
        },
        { '.ref': ['id', 'a'], '.nested.anotherRef': ['id', 'c'] },
      ),
    ).toEqual({
      key: 'value',
      ref: { id: '1', a: 'b' },
      nested: { k: 'v', anotherRef: { id: '2', c: 'd' } },
    });
  });

  it('should handle reference nested in another references', () => {
    expect(
      denormalize(
        { key: 'value', ref: '@@1' },
        {
          '@@1': { id: '1', nested: '@@2', extra: 1 },
          '@@2': { id: '2', c: 'd', extra: 1 },
        },
        { '.ref': ['id', 'nested'], '.ref.nested': ['id', 'c'] },
      ),
    ).toEqual({
      key: 'value',
      ref: { id: '1', nested: { id: '2', c: 'd' } },
    });
  });

  it('should handle arrays', () => {
    expect(
      denormalize(
        { x: 1, flat: ['@@1', '@@2'], nested: [{ x: '@@1' }, { x: '@@2' }] },
        {
          '@@1': { id: '1', nested: '@@3' },
          '@@2': { id: '2', nested: '@@4' },
          '@@3': { id: '3', x: 1, extra: 1 },
          '@@4': { id: '4', x: 2, extra: 2 },
        },
        {
          '.flat': ['id'],
          '.nested.x': ['id', 'nested'],
          '.nested.x.nested': ['id', 'x'],
        },
      ),
    ).toEqual({
      x: 1,
      flat: [{ id: '1' }, { id: '2' }],
      nested: [
        { x: { id: '1', nested: { id: '3', x: 1 } } },
        { x: { id: '2', nested: { id: '4', x: 2 } } },
      ],
    });
  });

  it('should handle one to one relationships', () => {
    expect(
      denormalize(
        ['@@1', '@@2', '@@3'],
        {
          '@@1': { id: '1', bestFriend: '@@2', extra: 1 },
          '@@2': { id: '2', bestFriend: '@@1', extra: 1 },
          '@@3': { id: '3', bestFriend: '@@3', extra: 1 },
        },
        { '': ['id', 'bestFriend'], '.bestFriend': ['id'] },
      ),
    ).toEqual([
      { id: '1', bestFriend: { id: '2' } },
      { id: '2', bestFriend: { id: '1' } },
      { id: '3', bestFriend: { id: '3' } },
    ]);
  });

  it('filters fields by the used keys given with each call', () => {
    const objects = { '@@1': { id: '1', a: 1, b: 2 } };

    expect(denormalize('@@1', objects, { '': ['id', 'a'] })).toEqual({
      id: '1',
      a: 1,
    });
    expect(denormalize('@@1', objects, { '': ['id', 'b'] })).toEqual({
      id: '1',
      b: 2,
    });
  });
});

describe('denormalizeReusing', () => {
  const objects = {
    '@@1': {
      id: '1',
      flag: true,
      created: new Date(5),
      status: { name: 'new' },
    },
    '@@2': {
      id: '2',
      flag: false,
      created: new Date(6),
      status: { name: 'open' },
    },
  };
  const usedKeys = { '.item': ['id', 'flag', 'created', 'status'] };
  const data = [
    { item: '@@1', tags: ['a'] },
    { item: '@@2', tags: ['b'] },
  ];
  // as the query held it before object 1 was flagged, with other Date instances
  const previous = [
    {
      item: {
        id: '1',
        flag: false,
        created: new Date(5),
        status: { name: 'new' },
      },
      tags: ['a'],
    },
    {
      item: {
        id: '2',
        flag: false,
        created: new Date(6),
        status: { name: 'open' },
      },
      tags: ['b'],
    },
  ];

  it('returns what denormalize does', () => {
    expect(denormalizeReusing(data, objects, usedKeys, previous)).toEqual(
      denormalize(data, objects, usedKeys),
    );
  });

  it('keeps the references of the parts equal to previous ones', () => {
    const result = denormalizeReusing(
      data,
      objects,
      usedKeys,
      previous,
    ) as typeof previous;

    expect(result).not.toBe(previous);
    expect(result[1]).toBe(previous[1]);
    expect(result[0]).not.toBe(previous[0]);
    expect(result[0].tags).toBe(previous[0].tags);
    expect(result[0].item.status).toBe(previous[0].item.status);
    // Dates are compared by value
    expect(result[0].item.created).toBe(previous[0].item.created);
  });

  it('returns previous when nothing changed', () => {
    const result = denormalizeReusing(data, objects, usedKeys, previous);

    expect(denormalizeReusing(data, objects, usedKeys, result)).toBe(result);
  });

  it('filters fields by the used keys', () => {
    const result = denormalizeReusing(data, objects, usedKeys, previous);
    const withExtraField = {
      ...objects,
      '@@2': { ...objects['@@2'], extra: 1 },
    };

    expect(denormalizeReusing(data, withExtraField, usedKeys, result)).toBe(
      result,
    );
  });

  it('makes a new object when previous lacks a field, even an undefined one', () => {
    const previousItem = { item: previous[1].item };

    const [result] = denormalizeReusing(
      [{ item: '@@2', tags: undefined }],
      objects,
      usedKeys,
      [previousItem],
    ) as [object];

    expect(result).not.toBe(previousItem);
    expect(result).toHaveProperty('tags', undefined);
  });

  it('denormalizes in full without matching previous data', () => {
    expect(denormalizeReusing(data, objects, usedKeys, undefined)).toEqual(
      denormalize(data, objects, usedKeys),
    );
    expect(
      denormalizeReusing(data, objects, usedKeys, previous.slice(1)),
    ).toEqual(denormalize(data, objects, usedKeys));
  });

  it("denormalizes in full where previous data isn't a plain object", () => {
    class Item {
      id: string;

      flag: boolean;

      constructor(id: string, flag: boolean) {
        this.id = id;
        this.flag = flag;
      }
    }
    const instance = new Item('2', false);
    const map = new Map();

    const item = denormalizeReusing(
      '@@2',
      { '@@2': { id: '2', flag: false } },
      {},
      instance,
    );
    const empty = denormalizeReusing({}, {}, {}, map);

    expect(item).toEqual({ id: '2', flag: false });
    expect(Object.getPrototypeOf(item)).toBe(Object.prototype);
    expect(empty).toEqual({});
    expect(empty).not.toBe(map);
  });
});
