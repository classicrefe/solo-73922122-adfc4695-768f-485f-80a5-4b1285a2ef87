import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from './App';

async function loadSampleAndOrganize(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: '载入示例' }));
  await user.click(screen.getByRole('button', { name: '整理字偶距' }));
}

describe('App flow', () => {
  it('organizes, changes a group value, then re-organizes using actual spacing', async () => {
    const user = userEvent.setup();
    render(<App />);
    await loadSampleAndOrganize(user);

    expect(screen.getByText('核对通过。')).toBeInTheDocument();
    // 示例中唯一非固定例外是 A × y = -45。
    const exceptionSection = screen
      .getByRole('heading', { name: '例外与固定字对' })
      .closest('section')!;
    const exceptionTable = exceptionSection.querySelectorAll('.flat-table')[0];
    expect(exceptionTable.textContent).toContain('A×y');
    expect(exceptionTable.textContent).toContain('-45');

    // 固定字对 V × , = -80 即使与组值相同也保留。
    const fixedRow = within(exceptionSection)
      .getAllByRole('row')
      .find((row) => row.textContent?.includes('V×,') && row.textContent?.includes('固定'));
    expect(fixedRow).toBeTruthy();
    expect(fixedRow!.textContent).toContain('-80');

    // 修改第 1 组（A/À/Á）对 c 的组默认值：-20 → -35。
    const groupInputs = screen.getAllByLabelText(/第 1 组 × c 组默认值/);
    const groupInput = groupInputs[0];
    await user.clear(groupInput);
    await user.type(groupInput, '-35');
    await user.tab();

    const actualMatrix = screen.getByRole('table', { name: /当前实际字偶距/ });
    const aRow = within(actualMatrix)
      .getAllByRole('row')
      .find((row) => within(row).queryByRole('rowheader', { name: 'A' }))!;
    expect(aRow.textContent).toContain('-35');
    expect(aRow.textContent).toContain('组值');

    // 固定值不变，例外仍用自身数值。
    const vRow = within(actualMatrix)
      .getAllByRole('row')
      .find((row) => within(row).queryByRole('rowheader', { name: 'V' }))!;
    expect(vRow.textContent).toContain('-80');
    expect(vRow.textContent).toContain('固定');

    // 再次整理：仍通过核对，固定标记保留，例外数重新最小化。
    await user.clear(screen.getByLabelText('再次整理 · 左字分组上限'));
    await user.type(screen.getByLabelText('再次整理 · 左字分组上限'), '2');
    await user.click(screen.getByRole('button', { name: '再次整理' }));

    expect(screen.getByText(/^已再次整理：使用当前实际间距/)).toBeInTheDocument();
    expect(screen.getByText('核对通过。')).toBeInTheDocument();

    const fixedAfter = within(
      screen.getByRole('heading', { name: '例外与固定字对' }).closest('section')!,
    )
      .getAllByRole('row')
      .find((row) => row.textContent?.includes('V×,'));
    expect(fixedAfter?.textContent).toContain('-80');
  });

  it('keeps a pinned value that equals the default and shows it in the fixed list', async () => {
    const user = userEvent.setup();
    render(<App />);
    await loadSampleAndOrganize(user);

    const fixedTable = screen
      .getByRole('heading', { name: '例外与固定字对' })
      .closest('section')!
      .querySelectorAll('.flat-table')[1]!;
    expect(fixedTable.textContent).toContain('同组值，仍保留');
  });

  it('shows parse errors and refuses to organize invalid input', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: '载入示例' }));
    const limit = screen.getByLabelText('左字分组数上限');
    await user.clear(limit);
    await user.type(limit, '9');
    await user.click(screen.getByRole('button', { name: '整理字偶距' }));

    expect(screen.getByRole('alert')).toHaveTextContent('分组上限须在 1 到 4 之间');
  });

  it('previews every pair one by one in the sample inspector', async () => {
    const user = userEvent.setup();
    render(<App />);
    await loadSampleAndOrganize(user);

    const inspector = screen.getByRole('heading', { name: /样字逐对查看/ }).closest('section')!;
    expect(within(inspector).getByText('1 / 16')).toBeInTheDocument();
    await user.click(within(inspector).getByLabelText('下一对'));
    expect(within(inspector).getByText('2 / 16')).toBeInTheDocument();
    await user.selectOptions(within(inspector).getAllByRole('combobox')[0], 'V');
    // V 有 4 个右字
    expect(within(inspector).getByText('1 / 4')).toBeInTheDocument();
  });
});

/** 实际间距总览中某个左字第 rightIndex 列的文本（如「-45例外」）。 */
function actualCellText(leftGlyph: string, rightIndex: number): string {
  const actualMatrix = screen.getByRole('table', { name: /当前实际字偶距/ });
  const row = within(actualMatrix)
    .getAllByRole('row')
    .find((candidate) => within(candidate).queryByRole('rowheader', { name: leftGlyph }))!;
  return within(row).getAllByRole('cell')[rightIndex].textContent ?? '';
}

const Y = 2; // 示例右字顺序：c, o, y, ,

describe('组值编辑：预览 / 确认 / 恢复', () => {
  it('typing -450 char by char keeps the -45 exception on its own value', async () => {
    const user = userEvent.setup();
    render(<App />);
    await loadSampleAndOrganize(user);

    const groupInput = screen.getByLabelText('第 1 组 × y 组默认值');
    await user.click(groupInput);
    await user.clear(groupInput);
    // 逐字输入，中途经过合法整数 -4、-45（等于例外 A×y 的值）。
    await user.type(groupInput, '-450');

    // 预览中：编辑开始时随组值的 À/Á 跟着变，例外 A×y 仍是自己的 -45。
    expect(screen.getByText(/正在预览组值改动/)).toBeInTheDocument();
    expect(actualCellText('À', Y)).toBe('-450组值');
    expect(actualCellText('Á', Y)).toBe('-450组值');
    expect(actualCellText('A', Y)).toBe('-45例外');
    // 录入矩阵只回写已确认的值：预览期间保持原样。
    expect(screen.getByLabelText('字偶距 À × y')).toHaveValue('-40');
    expect(screen.getByLabelText('字偶距 A × y')).toHaveValue('-45');

    await user.keyboard('{Enter}'); // 整格合法 → 确认 -450

    expect(screen.getByText('核对通过。')).toBeInTheDocument();
    expect(actualCellText('À', Y)).toBe('-450组值');
    expect(actualCellText('A', Y)).toBe('-45例外');
    // 确认后才回写录入矩阵。
    expect(screen.getByLabelText('字偶距 À × y')).toHaveValue('-450');
    expect(screen.getByLabelText('字偶距 A × y')).toHaveValue('-45');
    // 例外表仍列出 A×y = -45。
    const exceptionTable = screen
      .getByRole('heading', { name: '例外与固定字对' })
      .closest('section')!
      .querySelectorAll('.flat-table')[0];
    expect(exceptionTable.textContent).toContain('A×y');
    expect(exceptionTable.textContent).toContain('-45');
  });

  it('restores the pre-edit group value and spacings when the cell is not a valid integer', async () => {
    const user = userEvent.setup();
    render(<App />);
    await loadSampleAndOrganize(user);

    const groupInput = screen.getByLabelText('第 1 组 × y 组默认值');
    await user.click(groupInput);
    await user.clear(groupInput);
    // 「-4」是合法整数（预览生效），再敲「x」变非法。
    await user.type(groupInput, '-4x');
    expect(actualCellText('À', Y)).toBe('-4组值');

    await user.keyboard('{Enter}'); // 整格非法 → 恢复编辑前的 -40

    expect(screen.getByText('核对通过。')).toBeInTheDocument();
    expect(groupInput).toHaveValue('-40');
    expect(actualCellText('À', Y)).toBe('-40组值');
    expect(actualCellText('A', Y)).toBe('-45例外');
    expect(screen.getByLabelText('字偶距 À × y')).toHaveValue('-40');
  });

  it('merges an exception into the group value only when the confirmed value equals it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await loadSampleAndOrganize(user);

    const groupInput = screen.getByLabelText('第 1 组 × y 组默认值');
    // 确认 -45：等于例外 A×y 的值，按原规则并入随组值。
    await user.click(groupInput);
    await user.clear(groupInput);
    await user.type(groupInput, '-45');
    await user.keyboard('{Enter}');

    expect(screen.getByText('核对通过。')).toBeInTheDocument();
    expect(actualCellText('A', Y)).toBe('-45组值');
    const exceptionSection = screen
      .getByRole('heading', { name: '例外与固定字对' })
      .closest('section')!;
    expect(exceptionSection.textContent).toContain('无需例外');

    // 再确认 -40：A×y 在编辑开始时已是随组值，跟着变回 -40。
    await user.click(groupInput);
    await user.clear(groupInput);
    await user.type(groupInput, '-40');
    await user.keyboard('{Enter}');

    expect(actualCellText('A', Y)).toBe('-40组值');
    expect(screen.getByLabelText('字偶距 A × y')).toHaveValue('-40');
  });

  it('settles an in-progress edit before re-organizing with confirmed spacings', async () => {
    const user = userEvent.setup();
    render(<App />);
    await loadSampleAndOrganize(user);

    const groupInput = screen.getByLabelText('第 1 组 × y 组默认值');
    await user.click(groupInput);
    await user.clear(groupInput);
    await user.type(groupInput, '-450');
    // 不按 Enter，直接点「再次整理」：先失焦确认 -450，再用确认后的实际间距整理。
    await user.click(screen.getByRole('button', { name: '再次整理' }));

    expect(screen.getByText(/^已再次整理：使用当前实际间距/)).toBeInTheDocument();
    expect(screen.getByText('核对通过。')).toBeInTheDocument();
    expect(actualCellText('À', Y)).toBe('-450组值');
    expect(actualCellText('A', Y)).toBe('-45例外');
    expect(screen.getByLabelText('字偶距 À × y')).toHaveValue('-450');
    // 固定值与标记照留。
    expect(actualCellText('V', 3)).toBe('-80固定');
  });

  it('re-organizing with an invalid cell restores the confirmed value first', async () => {
    const user = userEvent.setup();
    render(<App />);
    await loadSampleAndOrganize(user);

    const groupInput = screen.getByLabelText('第 1 组 × y 组默认值');
    await user.click(groupInput);
    await user.clear(groupInput);
    await user.type(groupInput, '-7x'); // 「-7」预览生效，「x」使整格非法
    expect(actualCellText('À', Y)).toBe('-7组值');

    await user.click(screen.getByRole('button', { name: '再次整理' }));

    // 非法输入被放弃：按编辑前确认的 -40 整理。
    expect(screen.getByText(/^已再次整理：使用当前实际间距/)).toBeInTheDocument();
    expect(actualCellText('À', Y)).toBe('-40组值');
    expect(actualCellText('A', Y)).toBe('-45例外');
    expect(screen.getByLabelText('字偶距 À × y')).toHaveValue('-40');
  });
});
