import { describe, expect, it } from 'vitest';
import {
  applyGroupValue,
  emptyDraft,
  makeCells,
  pairViewsFromDraft,
  parseDraft,
  refreshPairs,
  sampleDraft,
  resizeCells,
  verifyFixedMarks,
  verifyResult,
  withGroupValue,
  type Draft,
} from './project';
import { organize } from './optimizer';

describe('parseDraft', () => {
  it('treats empty cells as 0 and accepts signed integers', () => {
    const draft: Draft = {
      lefts: ['A', 'V'],
      rights: ['o', 'y'],
      cells: [
        [
          { raw: '', pinned: false },
          { raw: '-25', pinned: true },
        ],
        [
          { raw: '+30', pinned: false },
          { raw: '0', pinned: false },
        ],
      ],
      groupLimitRaw: '2',
    };
    const outcome = parseDraft(draft);
    expect(outcome.errors).toEqual([]);
    expect(outcome.project?.values).toEqual([
      [0, -25],
      [30, 0],
    ]);
    expect(outcome.project?.pinned).toEqual([
      [false, true],
      [false, false],
    ]);
    expect(outcome.project?.groupLimit).toBe(2);
  });

  it('rejects non-integers, empty glyphs, duplicates and bad limits', () => {
    const draft: Draft = {
      lefts: ['A', 'A'],
      rights: ['o', ''],
      cells: resizeCells(makeCells(2, 2), 2, 2),
      groupLimitRaw: '5',
    };
    draft.cells[0][0] = { raw: '1.5', pinned: false };
    const outcome = parseDraft(draft);
    expect(outcome.project).toBeNull();
    const text = outcome.errors.join('\n');
    expect(text).toContain('重复');
    expect(text).toContain('不能为空');
    expect(text).toContain('整数');
    expect(text).toContain('1 到 2');
  });

  it('caps glyph counts implicitly by the draft arrays (max 10 enforced in UI)', () => {
    const draft = sampleDraft();
    const outcome = parseDraft(draft);
    expect(outcome.project?.lefts).toHaveLength(4);
    expect(outcome.project?.rights).toHaveLength(4);
  });

  it('uses 0 for an unfinished negative sign in the preview', () => {
    const draft = emptyDraft();
    draft.cells[0][0] = { raw: '-', pinned: false };
    const displays = pairViewsFromDraft(draft);
    expect(displays[0].pair.value).toBe(0);
  });
});

describe('sample flow', () => {
  const project = parseDraft(sampleDraft()).project!;

  it('organises the sample with one exception and a retained pin', () => {
    const result = organize(project);
    // {A, À, Á} 中 y 列多数为 -40，A 的 -45 成为唯一例外。
    expect(result.exceptionCount).toBe(1);
    expect(result.exceptions[0]).toMatchObject({ left: 'A', right: 'y', value: -45 });
    expect(result.fixedPairs).toHaveLength(1);
    expect(result.fixedPairs[0]).toMatchObject({ left: 'V', right: ',', value: -80 });
    expect(verifyResult(result, project.values, project.pinned)).toEqual([]);
    expect(verifyFixedMarks(result, project.values, project.pinned)).toEqual([]);
  });

  it('editing a group value only moves non-exception, non-pinned pairs', () => {
    const result = organize(project);
    const groupIndex = result.groups.findIndex((group) => group.members.includes('A'));
    expect(groupIndex).toBeGreaterThanOrEqual(0);
    const nextActual = applyGroupValue(result, project.values, groupIndex, 0, -35);
    const nextResult = withGroupValue(result, groupIndex, 0, -35);

    expect(nextResult.groups[groupIndex].values[0]).toBe(-35);
    // A 的 c 属于随组值，跟随改动
    expect(nextActual[0][0]).toBe(-35);
    // V 是另一组，不受影响
    expect(nextActual[3][0]).toBe(-40);
    // 固定字对数值保持
    expect(nextActual[3][3]).toBe(-80);
    expect(verifyResult(nextResult, nextActual, project.pinned)).toEqual([]);
    expect(verifyFixedMarks(nextResult, nextActual, project.pinned)).toEqual([]);
  });

  it('re-organising after edits preserves pins and recalculates from actual values', () => {    const result = organize(project);
    const groupIndex = result.groups.findIndex((group) => group.members.includes('A'));
    const edited = applyGroupValue(result, project.values, groupIndex, 0, -35);
    const reorganized = organize({ ...project, values: edited, groupLimit: 1 });

    expect(reorganized.fixedPairs).toHaveLength(1);
    expect(reorganized.fixedPairs[0]).toMatchObject({ left: 'V', right: ',', value: -80 });
    expect(verifyResult(reorganized, edited, project.pinned)).toEqual([]);
    expect(verifyFixedMarks(reorganized, edited, project.pinned)).toEqual([]);

    // 实际间距整体保留：每个非固定、非例外的值时都等于重排后的组值。
    let mismatched = 0;
    const groupByLeft = new Map<string, number>();
    reorganized.groups.forEach((group, index) =>
      group.members.forEach((member) => groupByLeft.set(member, index)),
    );
    edited.forEach((row, l) => {
      row.forEach((value, r) => {
        const gi = groupByLeft.get(reorganized.lefts[l])!;
        if (project.pinned[l][r]) return;
        if (value !== reorganized.groups[gi].values[r]) mismatched += 1;
      });
    });
    expect(mismatched).toBe(reorganized.exceptionCount);
  });
});

describe('refreshPairs', () => {
  it('drops an exception that becomes equal to the new group value', () => {
    const project = parseDraft(sampleDraft()).project!;
    const result = organize(project);
    // A × y = -45 是例外，组值为 -40。
    const groupIndex = result.groups.findIndex((group) => group.members.includes('A'));
    const rightIndex = result.rights.indexOf('y');
    expect(result.exceptions.some((pair) => pair.left === 'A' && pair.right === 'y')).toBe(true);

    const editedActual = applyGroupValue(result, project.values, groupIndex, rightIndex, -45);
    const refreshed = refreshPairs(
      withGroupValue(result, groupIndex, rightIndex, -45),
      editedActual,
      project.pinned,
    );
    // 组值改成 -45 后，À/Á 的 y 随组值变为 -45，A 的 y 也等于组值，不再例外。
    expect(editedActual[0][rightIndex]).toBe(-45);
    expect(refreshed.exceptions.some((pair) => pair.left === 'A' && pair.right === 'y')).toBe(
      false,
    );
    expect(verifyResult(refreshed, editedActual, project.pinned)).toEqual([]);
    expect(verifyFixedMarks(refreshed, editedActual, project.pinned)).toEqual([]);
  });
});
