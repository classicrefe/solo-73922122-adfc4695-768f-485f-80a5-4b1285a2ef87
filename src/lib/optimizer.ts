/**
 * 字偶距整理核心算法。
 *
 * 目标：把每个左字分进且只分进一组（组数不超过上限），为每组对每个右字
 * 选一个整数默认值，使「非固定字对」中实际值 ≠ 所属组默认值的字对
 * （即需要另列的例外）数量最少。
 *
 * 固定字对永远以自身数值单独列出，不参与例外数量的最小化；它们的存在
 * 也不会改变某个非固定字对是否属于例外。
 */

export interface OrganizeInput {
  lefts: string[];
  rights: string[];
  /** values[leftIndex][rightIndex]，所有字对均应有值（留空由调用方按 0 处理）。 */
  values: number[][];
  /** pinned[leftIndex][rightIndex]，固定字对。 */
  pinned: boolean[][];
  /** 左字分组数上限，1..lefts.length。 */
  groupLimit: number;
}

export interface OrganizeGroup {
  /** 按左字原始录入顺序排列。 */
  members: string[];
  memberIndexes: number[];
  /** 与 rights 对齐的组默认值。 */
  values: number[];
}

export interface OrganizePair {
  left: string;
  right: string;
  value: number;
  groupIndex: number;
}

export interface OrganizeResult {
  lefts: string[];
  rights: string[];
  groupLimit: number;
  groups: OrganizeGroup[];
  /** 非固定且实际值 ≠ 组默认值的字对，数量已经最小化。 */
  exceptions: OrganizePair[];
  /** 所有固定字对（即使数值与组默认值相同，也保留在这里）。 */
  fixedPairs: OrganizePair[];
  exceptionCount: number;
  fixedPairCount: number;
  /** 最少例外数（等于 exceptions.length）。 */
  cost: number;
}

interface BlockInfo {
  values: number[];
  cost: number;
}

const assert: (condition: unknown, message: string) => asserts condition = (
  condition,
  message,
) => {
  if (!condition) throw new Error(message);
};

export function organize(input: OrganizeInput): OrganizeResult {
  const { lefts, rights, values, pinned } = input;
  const leftCount = lefts.length;
  const rightCount = rights.length;

  assert(leftCount > 0, '至少需要一个左字');
  assert(rightCount > 0, '至少需要一个右字');
  assert(values.length === leftCount, '字偶距矩阵行数与左字数量不一致');
  assert(pinned.length === leftCount, '固定标记矩阵行数与左字数量不一致');
  for (let i = 0; i < leftCount; i += 1) {
    assert(values[i].length === rightCount, '字偶距矩阵列数与右字数量不一致');
    assert(pinned[i].length === rightCount, '固定标记矩阵列数与右字数量不一致');
  }

  const limit = Math.max(1, Math.min(Math.trunc(input.groupLimit) || 1, leftCount));

  const blockCache = new Map<number, BlockInfo>();
  const emptyBlock: BlockInfo = { values: new Array(rightCount).fill(0), cost: 0 };

  /** 单个左字集合作为一组时的最优组值与例外数。 */
  const evaluateBlock = (mask: number): BlockInfo => {
    if (mask === 0) return emptyBlock;
    const cached = blockCache.get(mask);
    if (cached) return cached;

    const blockValues = new Array<number>(rightCount).fill(0);
    let cost = 0;

    for (let r = 0; r < rightCount; r += 1) {
      const normalValues: number[] = [];
      const pinnedValues: number[] = [];
      for (let l = 0; l < leftCount; l += 1) {
        if ((mask & (1 << l)) === 0) continue;
        if (pinned[l][r]) pinnedValues.push(values[l][r]);
        else normalValues.push(values[l][r]);
      }

      if (normalValues.length > 0) {
        const { value, mismatch } = bestDefault(normalValues);
        blockValues[r] = value;
        cost += mismatch;
      } else {
        // 该列成员全部固定：组值仅供展示，不影响例外计数。
        blockValues[r] = pinnedValues.length > 0 ? bestDefault(pinnedValues).value : 0;
      }
    }

    const info = { values: blockValues, cost };
    blockCache.set(mask, info);
    return info;
  };

  const masks = new Array<number>(limit).fill(0);
  const assignment = new Array<number>(leftCount).fill(0);
  let bestCost = Number.POSITIVE_INFINITY;
  let bestGroupCount = Number.POSITIVE_INFINITY;
  let bestAssignment: number[] | null = null;

  const search = (index: number, maxLabel: number, cost: number): void => {
    if (index === leftCount) {
      const groupCount = maxLabel + 1;
      if (
        cost < bestCost ||
        (cost === bestCost && groupCount < bestGroupCount)
      ) {
        bestCost = cost;
        bestGroupCount = groupCount;
        bestAssignment = assignment.slice();
      }
      return;
    }

    // 加入成员只会让例外数不变或增加，因此可以安全剪枝。
    if (
      cost > bestCost ||
      (cost === bestCost && maxLabel + 1 >= bestGroupCount)
    ) {
      return;
    }

    const highestLabel = Math.min(maxLabel + 1, limit - 1);
    for (let label = 0; label <= highestLabel; label += 1) {
      const previous = masks[label];
      const next = previous | (1 << index);
      const delta = evaluateBlock(next).cost - evaluateBlock(previous).cost;
      masks[label] = next;
      assignment[index] = label;
      search(index + 1, Math.max(maxLabel, label), cost + delta);
      masks[label] = previous;
    }
  };

  search(0, -1, 0);

  // index >= 1 时必然存在可行分组，因此 bestAssignment 一定已赋值。
  assert(bestAssignment !== null, '未找到可行的分组方案');
  const chosen = bestAssignment as number[];

  const groupMasks: number[] = [];
  for (let l = 0; l < leftCount; l += 1) {
    const label = chosen[l];
    groupMasks[label] = (groupMasks[label] ?? 0) | (1 << l);
  }

  const groups: OrganizeGroup[] = [];
  for (let label = 0; label < groupMasks.length; label += 1) {
    const mask = groupMasks[label];
    const memberIndexes: number[] = [];
    for (let l = 0; l < leftCount; l += 1) {
      if (mask & (1 << l)) memberIndexes.push(l);
    }
    groups.push({
      members: memberIndexes.map((i) => lefts[i]),
      memberIndexes,
      values: evaluateBlock(mask).values.slice(),
    });
  }

  const exceptions: OrganizePair[] = [];
  const fixedPairs: OrganizePair[] = [];
  for (let l = 0; l < leftCount; l += 1) {
    const groupIndex = chosen[l];
    const group = groups[groupIndex];
    for (let r = 0; r < rightCount; r += 1) {
      const pair: OrganizePair = {
        left: lefts[l],
        right: rights[r],
        value: values[l][r],
        groupIndex,
      };
      if (pinned[l][r]) fixedPairs.push(pair);
      else if (values[l][r] !== group.values[r]) exceptions.push(pair);
    }
  }

  return {
    lefts: lefts.slice(),
    rights: rights.slice(),
    groupLimit: limit,
    groups,
    exceptions,
    fixedPairs,
    exceptionCount: exceptions.length,
    fixedPairCount: fixedPairs.length,
    cost: bestCost,
  };
}

/**
 * 从一组数值中选出例外最少的组默认值。
 * 计数相同时偏好更接近 0 的值，再偏好更小的值，保证结果确定。
 */
function bestDefault(numbers: number[]): { value: number; mismatch: number } {
  const counts = new Map<number, number>();
  for (const number of numbers) {
    counts.set(number, (counts.get(number) ?? 0) + 1);
  }

  let bestValue = 0;
  let bestCount = -1;
  let found = false;

  for (const [value, count] of counts) {
    if (
      !found ||
      count > bestCount ||
      (count === bestCount &&
        (Math.abs(value) < Math.abs(bestValue) ||
          (Math.abs(value) === Math.abs(bestValue) && value < bestValue)))
    ) {
      found = true;
      bestValue = value;
      bestCount = count;
    }
  }

  return { value: bestValue, mismatch: numbers.length - Math.max(bestCount, 0) };
}
