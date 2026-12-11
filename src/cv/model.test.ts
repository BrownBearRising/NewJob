import { describe, expect, it } from 'vitest';
import { move } from './model';

describe('move (Einträge im Master verschieben)', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('tauscht mit dem Nachbarn nach oben oder unten und behält die Objekte (IDs)', () => {
    expect(move(list, 1, -1).map((x) => x.id)).toEqual(['b', 'a', 'c']);
    expect(move(list, 1, 1).map((x) => x.id)).toEqual(['a', 'c', 'b']);
    expect(move(list, 1, -1)[0]).toBe(list[1]);
  });

  it('ändert nichts am Rand und lässt die Ausgangsliste unverändert', () => {
    expect(move(list, 0, -1).map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(move(list, 2, 1).map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(list.map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
});
