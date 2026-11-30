import { describe, expect, it } from 'vitest';
import { organize, type OrganizeInput, type OrganizeResult } from './optimizer';

function makeInput(
  values: number[][],
  pinned: boolean[][],
  groupLimit: number,
  lefts = values.map((_, i) => `L${i}`),
  rights = values[0].map((_, i) => `R${i}`),
): OrganizeInput {
  return { lefts, rights, values, pinned, groupLimit };
}

function fixed(value: boolean, height: number, width: number): boolean[][] {
  return Array.from({ length: height }, () =>
    Array.from({ length: width }, () => value),
  );
}

/** 枚举所有「左字 → 组标签」映射（标签规范化），返回最少例外数。 */
function bruteForceCost(input: OrganizeInput): number {
  const n = input.lefts.length;
  const rn = input.rights.length;
  let best = Number.POSITIVE_INFINITY;
  const labels = new Array<number>(n).fill(0);

  const evalCost = () => {
    const groupCount = Math.max(...labels) + 1;
    if (groupCount > input.groupLimit) return Number.POSITIVE_INFINITY;
    let total = 0;
    const groups: number[][] = Array.from({ length: groupCount }, () => []);
    labels.forEach((label, l) => groups[label].push(l));
    for (const members of groups) {
      for (let r = 0; r < rn; r += 1) {
        const normal = members
          .filter((l) => !input.pinned[l][r])
          .map((l) => input.values[l][r]);
        if (normal.length === 0) continue;
        const counts = new Map<number, number>();
        normal.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
        total += normal.length - Math.max(...counts.values());
      }
    }
    return total;
  };

  const walk = (index: number, maxLabel: number) => {
    if (index === n) {
      best = Math.min(best, evalCost());
      return;
    }
    for (let label = 0; label <= maxLabel + 1; label += 1) {
      labels[index] = label;
      walk(index + 1, Math.max(maxLabel, label));
    }
  };
  walk(0, -1);
  return best;
}

function expectConsistency(input: OrganizeInput, result: OrganizeResult) {
  expect(result.groups.length).toBeLessThanOrEqual(input.groupLimit);

  const leftGroup = new Map<string, number>();
  result.groups.forEach((group, index) => {
    expect(group.members.length).toBeGreaterThan(0);
    group.members.forEach((member) => {
      expect(leftGroup.has(member)).toBe(false);
      leftGroup.set(member, index);
    });
  });
  expect(leftGroup.size).toBe(input.lefts.length);

  let countedExceptions = 0;
  for (let l = 0; l < input.lefts.length; l += 1) {
    const groupIndex = leftGroup.get(input.lefts[l])!;
    for (let r = 0; r < input.rights.length; r += 1) {
      if (input.pinned[l][r]) continue;
      if (input.values[l][r] !== result.groups[groupIndex].values[r]) countedExceptions += 1;
    }
  }
  expect(result.exceptions.length).toBe(countedExceptions);
  expect(result.cost).toBe(countedExceptions);

  const fixedKeys = new Set(result.fixedPairs.map((pair) => `${pair.left}|${pair.right}`));
  for (let l = 0; l < input.lefts.length; l += 1) {
    for (let r = 0; r < input.rights.length; r += 1) {
      if (!input.pinned[l][r]) continue;
      expect(fixedKeys.has(`${input.lefts[l]}|${input.rights[r]}`)).toBe(true);
    }
  }
  expect(result.fixedPairs.length).toBe(
    input.pinned.flat().filter(Boolean).length,
  );
}

describe('organize', () => {
  it('groups identical rows and keeps a pin whose value equals the group value', () => {
    const values = [
      [-20, -30],
      [-20, -30],
      [-20, -30],
    ];
    const pinned = fixed(false, 3, 2);
    pinned[2][1] = true; // 等于组值，也必须保留
    const input = makeInput(values, pinned, 1);
    const result = organize(input);

    expect(result.groups).toHaveLength(1);
    expect(result.groups[0].members).toEqual(['L0', 'L1', 'L2']);
    expect(result.groups[0].values).toEqual([-20, -30]);
    expect(result.exceptions).toEqual([]);
    expect(result.fixedPairs).toHaveLength(1);
    expect(result.fixedPairs[0]).toMatchObject({
      left: 'L2',
      right: 'R1',
      value: -30,
      groupIndex: 0,
    });
    expectConsistency(input, result);
  });

  it('uses the group limit and minimises exceptions', () => {
    const values = [
      [-10, -10],
      [-10, -50],
      [-10, -50],
    ];
    const input = makeInput(values, fixed(false, 3, 2), 2);
    const result = organize(input);

    expect(result.groups).toHaveLength(2);
    expect(result.exceptionCount).toBe(0);
    expectConsistency(input, result);

    const oneGroup = organize(makeInput(values, fixed(false, 3, 2), 1));
    expect(oneGroup.groups).toHaveLength(1);
    expect(oneGroup.exceptionCount).toBe(1); // L1、L2 的 -50 无法与 -10 同组免例外
    expectConsistency(makeInput(values, fixed(false, 3, 2), 1), oneGroup);
  });

  it('never lets a pin force a group default', () => {
    const values = [
      [10, 10],
      [10, 25],
    ];
    const pinned = fixed(false, 2, 2);
    pinned[1][1] = true;
    const result = organize(makeInput(values, pinned, 1));

    expect(result.groups).toHaveLength(1);
    expect(result.groups[0].values).toEqual([10, 10]);
    expect(result.exceptions).toEqual([]);
    expect(result.fixedPairs).toHaveLength(1);
    expect(result.fixedPairs[0].value).toBe(25);
  });

  it('prefers fewer groups on equal exception counts', () => {
    const values = [
      [-5, -5],
      [-5, -5],
    ];
    const result = organize(makeInput(values, fixed(false, 2, 2), 2));
    expect(result.groups).toHaveLength(1);
    expect(result.exceptionCount).toBe(0);
  });

  it('matches brute force on many random small instances', () => {
    let seed = 20261129;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    for (let trial = 0; trial < 160; trial += 1) {
      const n = 1 + Math.floor(random() * 5);
      const rn = 1 + Math.floor(random() * 4);
      const values = Array.from({ length: n }, () =>
        Array.from({ length: rn }, () => Math.floor(random() * 5) * 5 - 10),
      );
      const pinned = Array.from({ length: n }, () =>
        Array.from({ length: rn }, () => random() < 0.15),
      );
      const pinCount = pinned.flat().filter(Boolean).length;
      if (pinCount === n * rn) continue; // 全固定时无约束意义，仍会跑，但跳过随机边角
      const limit = 1 + Math.floor(random() * n);
      const input = makeInput(values, pinned, limit);
      const result = organize(input);

      expectConsistency(input, result);
      expect(result.exceptionCount).toBe(bruteForceCost(input));
      expect(result.groups.length).toBeLessThanOrEqual(limit);
    }
  });

  it('handles the maximum 10 x 10 input quickly', () => {
    const values = Array.from({ length: 10 }, (_, l) =>
      Array.from({ length: 10 }, (_, r) => ((l * 7 + r * 13) % 7) * 10 - 30),
    );
    const pinned = Array.from({ length: 10 }, (_, l) =>
      Array.from({ length: 10 }, (_, r) => (l + r) % 11 === 0),
    );
    const started = performance.now();
    const input = makeInput(values, pinned, 10);
    const result = organize(input);
    const elapsed = performance.now() - started;

    expectConsistency(input, result);
    expect(elapsed).toBeLessThan(4000);
  });
});
