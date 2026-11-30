import type { OrganizePair, OrganizeResult } from './optimizer';

export const MAX_GLYPHS = 10;

export interface CellDraft {
  raw: string;
  pinned: boolean;
}

export interface Draft {
  lefts: string[];
  rights: string[];
  /** cells[leftIndex][rightIndex] */
  cells: CellDraft[][];
  groupLimitRaw: string;
}

export interface ParsedProject {
  lefts: string[];
  rights: string[];
  values: number[][];
  pinned: boolean[][];
  groupLimit: number;
}

export interface ParseOutcome {
  errors: string[];
  project: ParsedProject | null;
}

export type PairKind = 'fixed' | 'exception' | 'default' | 'plain';

export interface PairView {
  left: string;
  right: string;
  leftIndex: number;
  rightIndex: number;
  value: number;
  kind: PairKind;
  groupIndex: number | null;
  groupDefault: number | null;
  /** 说明文字，例如「第 1 组 · 组值 -20」。 */
  detail: string;
}

export type DisplayKind = 'fixed' | 'exception' | 'default' | 'group' | 'plain';

export interface PairDisplay {
  pair: PairView;
  displayKind: DisplayKind;
}

const INTEGER_PATTERN = /^[+-]?\d+$/;

export function parseInteger(raw: string): number | null {
  const trimmed = raw.trim();
  if (!INTEGER_PATTERN.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : null;
}

export function makeCells(leftCount: number, rightCount: number): CellDraft[][] {
  return Array.from({ length: leftCount }, () =>
    Array.from({ length: rightCount }, () => ({ raw: '', pinned: false })),
  );
}

export function emptyDraft(): Draft {
  return {
    lefts: ['A'],
    rights: ['V'],
    cells: makeCells(1, 1),
    groupLimitRaw: '1',
  };
}

export function sampleDraft(): Draft {
  const lefts = ['A', 'À', 'Á', 'V'];
  const rights = ['c', 'o', 'y', ','];
  const values = [
    [-20, -30, -45, -60],
    [-20, -30, -40, -60],
    [-20, -30, -40, -60],
    [-40, -50, -50, -80],
  ];
  const cells = values.map((row) =>
    row.map((value) => ({ raw: String(value), pinned: false })),
  );
  // V 与逗号固定，且该值恰好等于所在组的默认值：固定标记仍须保留。
  cells[3][3].pinned = true;

  return { lefts, rights, cells, groupLimitRaw: '2' };
}

export function resizeCells(
  cells: CellDraft[][],
  leftCount: number,
  rightCount: number,
): CellDraft[][] {
  return Array.from({ length: leftCount }, (_, leftIndex) =>
    Array.from({ length: rightCount }, (_, rightIndex) => {
      const existing = cells[leftIndex]?.[rightIndex];
      return existing ? { ...existing } : { raw: '', pinned: false };
    }),
  );
}

export function parseDraft(draft: Draft): ParseOutcome {
  const errors: string[] = [];
  const lefts = draft.lefts.map((glyph) => glyph.trim());
  const rights = draft.rights.map((glyph) => glyph.trim());
  // 矩阵尺寸与字形数量保持一致，避免缺行缺列导致后续整理越界。
  const cells = resizeCells(draft.cells, lefts.length, rights.length);

  const seenLefts = new Set<string>();
  if (lefts.length > MAX_GLYPHS) errors.push(`左字最多 ${MAX_GLYPHS} 个`);
  if (rights.length > MAX_GLYPHS) errors.push(`右字最多 ${MAX_GLYPHS} 个`);
  lefts.forEach((glyph, index) => {
    if (!glyph) errors.push(`第 ${index + 1} 个左字不能为空`);
    else if (seenLefts.has(glyph)) errors.push(`左字「${glyph}」重复`);
    seenLefts.add(glyph);
  });

  const seenRights = new Set<string>();
  rights.forEach((glyph, index) => {
    if (!glyph) errors.push(`第 ${index + 1} 个右字不能为空`);
    else if (seenRights.has(glyph)) errors.push(`右字「${glyph}」重复`);
    seenRights.add(glyph);
  });

  const values: number[][] = [];
  const pinned: boolean[][] = [];
  cells.forEach((row, leftIndex) => {
    const valueRow: number[] = [];
    const pinRow: boolean[] = [];
    row.forEach((cell, rightIndex) => {
      const raw = cell.raw.trim();
      if (raw === '') {
        valueRow.push(0);
      } else {
        const parsed = parseInteger(raw);
        if (parsed === null) {
          const leftLabel = lefts[leftIndex] || `左${leftIndex + 1}`;
          const rightLabel = rights[rightIndex] || `右${rightIndex + 1}`;
          errors.push(`「${leftLabel} × ${rightLabel}」的字偶距必须是整数`);
          valueRow.push(0);
        } else {
          valueRow.push(parsed);
        }
      }
      pinRow.push(cell.pinned);
    });
    values.push(valueRow);
    pinned.push(pinRow);
  });

  const limit = parseInteger(draft.groupLimitRaw);
  if (limit === null) {
    errors.push('分组上限必须是整数');
  } else if (limit < 1 || limit > lefts.length) {
    errors.push(`分组上限须在 1 到 ${lefts.length} 之间`);
  }

  if (errors.length > 0) return { errors, project: null };

  return {
    errors: [],
    project: {
      lefts,
      rights,
      values,
      pinned,
      groupLimit: limit as number,
    },
  };
}

export function pairViewsFromDraft(draft: Draft): PairDisplay[] {
  const lefts = draft.lefts.map((glyph, index) => glyph.trim() || `左${index + 1}`);
  const rights = draft.rights.map((glyph, index) => glyph.trim() || `右${index + 1}`);
  const displays: PairDisplay[] = [];

  draft.cells.forEach((row, leftIndex) => {
    row.forEach((cell, rightIndex) => {
      const value = parseInteger(cell.raw) ?? 0;
      const isFixed = cell.pinned;
      displays.push({
        pair: {
          left: lefts[leftIndex],
          right: rights[rightIndex],
          leftIndex,
          rightIndex,
          value,
          kind: isFixed ? 'fixed' : 'plain',
          groupIndex: null,
          groupDefault: null,
          detail: isFixed ? '固定字对 · 保留自身数值' : '待整理 · 实际字偶距',
        },
        displayKind: isFixed ? 'fixed' : 'plain',
      });
    });
  });

  return displays;
}

export function pairViewsFromResult(
  result: OrganizeResult,
  actual: number[][],
): PairDisplay[] {
  const exceptionKeys = new Set(
    result.exceptions.map((pair) => `${pair.left}\u0000${pair.right}`),
  );
  const fixedKeys = new Set(
    result.fixedPairs.map((pair) => `${pair.left}\u0000${pair.right}`),
  );
  const groupByLeft = new Map<string, number>();
  result.groups.forEach((group, groupIndex) => {
    group.members.forEach((member) => groupByLeft.set(member, groupIndex));
  });

  const displays: PairDisplay[] = [];
  result.lefts.forEach((left, leftIndex) => {
    result.rights.forEach((right, rightIndex) => {
      const value = actual[leftIndex][rightIndex];
      const groupIndex = groupByLeft.get(left) ?? 0;
      const groupDefault = result.groups[groupIndex]?.values[rightIndex] ?? null;
      const key = `${left}\u0000${right}`;
      const isFixed = fixedKeys.has(key);
      const isException = exceptionKeys.has(key);
      const kind: PairKind = isFixed
        ? 'fixed'
        : isException
          ? 'exception'
          : 'default';

      let displayKind: DisplayKind;
      let detail: string;
      if (kind === 'fixed') {
        displayKind = 'fixed';
        detail =
          groupDefault !== null && value === groupDefault
            ? `第 ${groupIndex + 1} 组 · 固定值 ${value}（与组值相同仍保留）`
            : `第 ${groupIndex + 1} 组 · 固定值 ${value}`;
      } else if (kind === 'exception') {
        displayKind = 'exception';
        detail =
          value === groupDefault
            ? `第 ${groupIndex + 1} 组 · 例外值 ${value}（已与组值相同）`
            : `第 ${groupIndex + 1} 组 · 例外值 ${value}，组值 ${groupDefault}`;
      } else {
        displayKind = 'group';
        detail = `第 ${groupIndex + 1} 组 · 组值 ${value}`;
      }

      displays.push({
        pair: {
          left,
          right,
          leftIndex,
          rightIndex,
          value,
          kind,
          groupIndex,
          groupDefault,
          detail,
        },
        displayKind,
      });
    });
  });

  return displays;
}

/**
 * 改组值后同步实际间距矩阵：
 * - 固定字对保留自身数值；
 * - 当前例外字对保留自身数值；
 * - 同组其余字对跟随新的组值。
 */
export function applyGroupValue(
  result: OrganizeResult,
  actual: number[][],
  groupIndex: number,
  rightIndex: number,
  value: number,
): number[][] {
  const exceptionKeys = new Set(
    result.exceptions.map((pair) => `${pair.left}\u0000${pair.right}`),
  );
  const fixedKeys = new Set(
    result.fixedPairs.map((pair) => `${pair.left}\u0000${pair.right}`),
  );
  const next = actual.map((row) => row.slice());
  const group = result.groups[groupIndex];

  group.memberIndexes.forEach((leftIndex) => {
    const left = result.lefts[leftIndex];
    const right = result.rights[rightIndex];
    const key = `${left}\u0000${right}`;
    if (fixedKeys.has(key) || exceptionKeys.has(key)) return;
    next[leftIndex][rightIndex] = value;
  });

  return next;
}

export function withGroupValue(
  result: OrganizeResult,
  groupIndex: number,
  rightIndex: number,
  value: number,
): OrganizeResult {
  const groups = result.groups.map((group, index) =>
    index === groupIndex
      ? { ...group, values: group.values.map((old, r) => (r === rightIndex ? value : old)) }
      : group,
  );
  return { ...result, groups };
}

/**
 * 根据当前分组与实际间距重新计算例外表与固定表。
 * 改组值后某个旧例外可能恰好等于新组值，此时它不再是例外。
 */
export function refreshPairs(
  result: OrganizeResult,
  actual: number[][],
  pinned: boolean[][],
): OrganizeResult {
  const groupByLeft = new Map<string, number>();
  result.groups.forEach((group, groupIndex) =>
    group.members.forEach((member) => groupByLeft.set(member, groupIndex)),
  );

  const exceptions: OrganizePair[] = [];
  const fixedPairs: OrganizePair[] = [];

  result.lefts.forEach((left, leftIndex) => {
    const groupIndex = groupByLeft.get(left) ?? 0;
    result.rights.forEach((right, rightIndex) => {
      const pair: OrganizePair = {
        left,
        right,
        value: actual[leftIndex][rightIndex],
        groupIndex,
      };
      if (pinned[leftIndex][rightIndex]) {
        fixedPairs.push(pair);
        return;
      }
      if (pair.value !== result.groups[groupIndex].values[rightIndex]) {
        exceptions.push(pair);
      }
    });
  });

  return {
    ...result,
    exceptions,
    fixedPairs,
    exceptionCount: exceptions.length,
    fixedPairCount: fixedPairs.length,
    cost: exceptions.length,
  };
}

/**
 * 核对整理结果是否与实际间距一一对应：
 * 每个固定字对保留自身数值；每个非固定字对要么等于组值，要么在例外表中
 * 且使用自身数值；例外表只包含真正的偏差。
 */
export function verifyResult(
  result: OrganizeResult,
  actual: number[][],
  pinned: boolean[][],
): string[] {
  const problems: string[] = [];
  const exceptionKeys = new Set<string>();
  result.exceptions.forEach((pair) => exceptionKeys.add(`${pair.left}\u0000${pair.right}`));
  const fixedKeys = new Set<string>();
  result.fixedPairs.forEach((pair) => fixedKeys.add(`${pair.left}\u0000${pair.right}`));

  const groupByLeft = new Map<string, number>();
  result.groups.forEach((group, groupIndex) =>
    group.members.forEach((member) => groupByLeft.set(member, groupIndex)),
  );

  result.lefts.forEach((left, leftIndex) => {
    result.rights.forEach((right, rightIndex) => {
      const key = `${left}\u0000${right}`;
      const value = actual[leftIndex][rightIndex];
      const groupIndex = groupByLeft.get(left);
      if (groupIndex === undefined) {
        problems.push(`左字「${left}」没有分组`);
        return;
      }
      const groupDefault = result.groups[groupIndex]?.values[rightIndex];

      if (pinned[leftIndex][rightIndex]) {
        if (!fixedKeys.has(key)) problems.push(`固定字对「${left} × ${right}」未列入固定表`);
        // 固定字对以自身数值单独列出，可以偏离组值。
        return;
      }
      if (fixedKeys.has(key)) {
        problems.push(`「${left} × ${right}」未固定却出现在固定表`);
      }

      if (value !== groupDefault && !exceptionKeys.has(key)) {
        problems.push(`「${left} × ${right}」偏离组值但未列为例外`);
      }
      if (value === groupDefault && exceptionKeys.has(key)) {
        problems.push(`「${left} × ${right}」等于组值却被列为例外`);
      }
    });
  });

  const seenException = new Set<string>();
  result.exceptions.forEach((pair) => {
    const key = `${pair.left}\u0000${pair.right}`;
    if (seenException.has(key)) problems.push(`例外「${pair.left} × ${pair.right}」重复`);
    seenException.add(key);
  });

  result.groups.forEach((group, groupIndex) => {
    if (group.members.length === 0) problems.push(`第 ${groupIndex + 1} 组没有成员`);
  });

  return problems;
}

/** 固定字对与实际数值是否一致（用于检查固定标记未丢失）。 */
export function verifyFixedMarks(
  result: OrganizeResult,
  actual: number[][],
  pinned: boolean[][],
): string[] {
  const problems: string[] = [];
  result.lefts.forEach((left, leftIndex) => {
    result.rights.forEach((right, rightIndex) => {
      if (!pinned[leftIndex][rightIndex]) return;
      const fixed = result.fixedPairs.find(
        (pair) => pair.left === left && pair.right === right,
      );
      if (!fixed) problems.push(`固定字对「${left} × ${right}」丢失固定标记`);
      else if (fixed.value !== actual[leftIndex][rightIndex]) {
        problems.push(`固定字对「${left} × ${right}」数值被改动`);
      }
    });
  });
  return problems;
}
