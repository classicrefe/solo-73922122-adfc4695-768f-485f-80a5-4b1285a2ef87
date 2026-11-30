import type { CellDraft, Draft } from '../lib/project';
import { MAX_GLYPHS, resizeCells } from '../lib/project';

interface Props {
  draft: Draft;
  onChange: (draft: Draft) => void;
}

export default function InputEditor({ draft, onChange }: Props) {
  const leftCount = draft.lefts.length;
  const rightCount = draft.rights.length;

  const updateLeft = (index: number, value: string) => {
    const lefts = draft.lefts.map((glyph, i) => (i === index ? value : glyph));
    onChange({ ...draft, lefts });
  };

  const updateRight = (index: number, value: string) => {
    const rights = draft.rights.map((glyph, i) => (i === index ? value : glyph));
    onChange({ ...draft, rights });
  };

  const addLeft = () => {
    if (leftCount >= MAX_GLYPHS) return;
    onChange({
      ...draft,
      lefts: [...draft.lefts, ''],
      cells: resizeCells(draft.cells, leftCount + 1, rightCount),
    });
  };

  const removeLeft = (index: number) => {
    if (leftCount <= 1) return;
    const cells = resizeCells(draft.cells, leftCount, rightCount).filter(
      (_, i) => i !== index,
    );
    const limit = Number(draft.groupLimitRaw);
    onChange({
      ...draft,
      lefts: draft.lefts.filter((_, i) => i !== index),
      cells,
      groupLimitRaw:
        Number.isInteger(limit) && limit > leftCount - 1
          ? String(leftCount - 1)
          : draft.groupLimitRaw,
    });
  };

  const addRight = () => {
    if (rightCount >= MAX_GLYPHS) return;
    onChange({
      ...draft,
      rights: [...draft.rights, ''],
      cells: resizeCells(draft.cells, leftCount, rightCount + 1),
    });
  };

  const removeRight = (index: number) => {
    if (rightCount <= 1) return;
    onChange({
      ...draft,
      rights: draft.rights.filter((_, i) => i !== index),
      cells: draft.cells.map((row) => row.filter((_, i) => i !== index)),
    });
  };

  const updateCell = (leftIndex: number, rightIndex: number, patch: Partial<CellDraft>) => {
    const cells = draft.cells.map((row, li) =>
      row.map((cell, ri) =>
        li === leftIndex && ri === rightIndex ? { ...cell, ...patch } : cell,
      ),
    );
    onChange({ ...draft, cells });
  };

  const fillFromRow = (leftIndex: number) => {
    const source = draft.cells[leftIndex][0].raw;
    const cells = draft.cells.map((row, li) =>
      li === leftIndex ? row.map((cell) => ({ ...cell, raw: source })) : row,
    );
    onChange({ ...draft, cells });
  };

  return (
    <section className="panel" aria-labelledby="input-heading">
      <header className="panel-head">
        <h2 id="input-heading">一 · 录入字形与字偶距</h2>
        <p>
          左右各 1–{MAX_GLYPHS} 个字。逐对填整数；留空按 <b>0</b>。勾选「固定」的字对会
          始终保留自身数值与固定标记。
        </p>
      </header>

      <div className="glyph-lists">
        <div className="glyph-list">
          <h3>左字 <span className="count">{leftCount}/{MAX_GLYPHS}</span></h3>
          <div className="glyph-chips">
            {draft.lefts.map((glyph, index) => (
              <div className="glyph-chip" key={index}>
                <input
                  type="text"
                  value={glyph}
                  maxLength={4}
                  aria-label={`左字 ${index + 1}`}
                  placeholder="字"
                  onChange={(event) => updateLeft(index, event.target.value)}
                />
                <button
                  type="button"
                  className="chip-remove"
                  aria-label={`删除左字 ${index + 1}`}
                  disabled={leftCount <= 1}
                  onClick={() => removeLeft(index)}
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              className="chip-add"
              disabled={leftCount >= MAX_GLYPHS}
              onClick={addLeft}
            >
              + 左字
            </button>
          </div>
        </div>

        <div className="glyph-list">
          <h3>右字 <span className="count">{rightCount}/{MAX_GLYPHS}</span></h3>
          <div className="glyph-chips">
            {draft.rights.map((glyph, index) => (
              <div className="glyph-chip" key={index}>
                <input
                  type="text"
                  value={glyph}
                  maxLength={4}
                  aria-label={`右字 ${index + 1}`}
                  placeholder="字"
                  onChange={(event) => updateRight(index, event.target.value)}
                />
                <button
                  type="button"
                  className="chip-remove"
                  aria-label={`删除右字 ${index + 1}`}
                  disabled={rightCount <= 1}
                  onClick={() => removeRight(index)}
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              className="chip-add"
              disabled={rightCount >= MAX_GLYPHS}
              onClick={addRight}
            >
              + 右字
            </button>
          </div>
        </div>
      </div>

      <div className="matrix-wrap">
        <table className="matrix">
          <caption className="sr-only">字偶距录入矩阵</caption>
          <thead>
            <tr>
              <th scope="col" className="corner">左 \ 右</th>
              {draft.rights.map((glyph, index) => (
                <th scope="col" key={index}>{glyph.trim() || `右${index + 1}`}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {draft.lefts.map((leftGlyph, leftIndex) => (
              <tr key={leftIndex}>
                <th scope="row" className="row-head">
                  <span>{leftGlyph.trim() || `左${leftIndex + 1}`}</span>
                  <button
                    type="button"
                    className="row-fill"
                    title="用本行第一格的值填满整行"
                    onClick={() => fillFromRow(leftIndex)}
                  >
                    整行
                  </button>
                </th>
                {draft.rights.map((rightGlyph, rightIndex) => {
                  const cell = draft.cells[leftIndex][rightIndex];
                  return (
                    <td key={rightIndex} className={cell.pinned ? 'pinned-cell' : ''}>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="cell-value"
                        aria-label={`字偶距 ${leftGlyph.trim() || `左${leftIndex + 1}`} × ${rightGlyph.trim() || `右${rightIndex + 1}`}`}
                        value={cell.raw}
                        placeholder="0"
                        onChange={(event) =>
                          updateCell(leftIndex, rightIndex, { raw: event.target.value })
                        }
                      />
                      <label className="pin-label">
                        <input
                          type="checkbox"
                          checked={cell.pinned}
                          aria-label={`固定 ${leftGlyph.trim() || `左${leftIndex + 1}`} × ${rightGlyph.trim() || `右${rightIndex + 1}`}`}
                          onChange={(event) =>
                            updateCell(leftIndex, rightIndex, { pinned: event.target.checked })
                          }
                        />
                        固定
                      </label>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="limit-row">
        <label htmlFor="group-limit">左字分组数上限</label>
        <input
          id="group-limit"
          type="text"
          inputMode="numeric"
          className="int-input"
          value={draft.groupLimitRaw}
          onChange={(event) => onChange({ ...draft, groupLimitRaw: event.target.value })}
        />
        <span className="hint">1 – {leftCount}，每个左字只会进入一个组</span>
      </div>
    </section>
  );
}
