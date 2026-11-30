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
