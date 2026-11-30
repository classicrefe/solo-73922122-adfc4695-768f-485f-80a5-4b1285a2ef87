import { useMemo, useState } from 'react';
import type { PairDisplay } from '../lib/project';
import PairPreview from './PairPreview';

interface Props {
  displays: PairDisplay[];
  title: string;
  subtitle: string;
  basis: string;
}

export default function PairInspector({ displays, title, subtitle, basis }: Props) {
  const [left, setLeft] = useState<string>('all');
  const [right, setRight] = useState<string>('all');
  const [index, setIndex] = useState(0);

  const lefts = useMemo(
    () => Array.from(new Set(displays.map((item) => item.pair.left))),
    [displays],
  );
  const rights = useMemo(
    () => Array.from(new Set(displays.map((item) => item.pair.right))),
    [displays],
  );

  const filtered = useMemo(
    () =>
      displays.filter(
        (item) =>
          (left === 'all' || item.pair.left === left) &&
          (right === 'all' || item.pair.right === right),
      ),
    [displays, left, right],
  );
  const safeIndex = filtered.length === 0 ? 0 : Math.min(index, filtered.length - 1);
  const current = filtered[safeIndex];
  const step = (delta: number) => {
    if (filtered.length === 0) return;
    setIndex((safeIndex + delta + filtered.length) % filtered.length);
  };

  const jumpTo = (leftGlyph: string, rightGlyph: string) => {
    setLeft(leftGlyph);
    setRight(rightGlyph);
    setIndex(0);
  };

  return (
    <section className="panel" aria-labelledby="inspect-heading">
      <header className="panel-head">
        <h2 id="inspect-heading">三 · 样字逐对查看</h2>
        <p>{subtitle}</p>
        <p className="basis">{basis}</p>
      </header>

      <div className="inspector">
        <div className="inspector-controls">
          <label>
            左字
            <select value={left} onChange={(event) => { setLeft(event.target.value); setIndex(0); }}>
              <option value="all">全部</option>
              {lefts.map((glyph) => (
                <option value={glyph} key={glyph}>{glyph}</option>
              ))}
            </select>
          </label>
          <label>
            右字
            <select value={right} onChange={(event) => { setRight(event.target.value); setIndex(0); }}>
              <option value="all">全部</option>
              {rights.map((glyph) => (
                <option value={glyph} key={glyph}>{glyph}</option>
              ))}
            </select>
          </label>
          <div className="stepper">
            <button
              type="button"
              className="ghost-button"
              onClick={() => step(-1)}
              disabled={filtered.length === 0}
              aria-label="上一对"
            >
              ← 上一对
            </button>
            <span className="stepper-count" aria-live="polite">
              {filtered.length === 0 ? '0 / 0' : `${safeIndex + 1} / ${filtered.length}`}
            </span>
            <button
              type="button"
              className="ghost-button"
              onClick={() => step(1)}
              disabled={filtered.length === 0}
              aria-label="下一对"
            >
              下一对 →
            </button>
          </div>
        </div>

        {current ? (
          <PairPreview
            left={current.pair.left}
            right={current.pair.right}
            value={current.pair.value}
            status={current.displayKind === 'default' ? 'group' : current.displayKind}
            detail={current.pair.detail}
            context={title}
          />
        ) : (
          <p className="muted">没有符合筛选的字对。</p>
        )}

        <div className="pair-strip" role="list">
          {filtered.map((item, itemIndex) => {
            const status = item.displayKind === 'default' ? 'group' : item.displayKind;
            return (
              <button
                type="button"
                role="listitem"
                key={`${item.pair.left}-${item.pair.right}`}
                className={`strip-item status-${status} ${itemIndex === safeIndex ? 'is-current' : ''}`}
                onClick={() => setIndex(itemIndex)}
                title={`${item.pair.left} × ${item.pair.right} = ${item.pair.value}`}
                aria-pressed={itemIndex === safeIndex}
                // 大矩阵时仍可一一点选，不额外分页。
              >
                <span className="strip-pair">
                  {item.pair.left}
                  <span className="times">×</span>
                  {item.pair.right}
                </span>
                <span className="strip-value">{item.pair.value}</span>
              </button>
            );
          })}
        </div>

        <details className="inspector-jump">
          <summary>按矩阵定位</summary>
          <div className="jump-grid">
            {lefts.map((leftGlyph) =>
              rights.map((rightGlyph) => (
                <button
                  type="button"
                  key={`${leftGlyph}-${rightGlyph}`}
                  className="jump-cell"
                  onClick={() => jumpTo(leftGlyph, rightGlyph)}
                >
                  {leftGlyph}×{rightGlyph}
                </button>
              )),
            )}
          </div>
        </details>
      </div>
    </section>
  );
}
