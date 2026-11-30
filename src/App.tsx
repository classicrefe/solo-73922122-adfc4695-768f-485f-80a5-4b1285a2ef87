import { useMemo, useState } from 'react';
import InputEditor from './components/InputEditor';
import GroupTable from './components/GroupTable';
import ExceptionPanel from './components/ExceptionPanel';
import PairInspector from './components/PairInspector';
import { organize, type OrganizeResult } from './lib/optimizer';
import {
  applyGroupValue,
  emptyDraft,
  pairViewsFromDraft,
  pairViewsFromResult,
  parseDraft,
  sampleDraft,
  refreshPairs,
  verifyFixedMarks,
  verifyResult,
  withGroupValue,
  type Draft,
  type PairDisplay,
} from './lib/project';

/** 一次组值编辑开始时的确认态：预览与取消都以此为基。 */
interface EditBase {
  result: OrganizeResult;
  actual: number[][];
  problems: string[];
  basis: string;
  edited: boolean;
}

interface Session {
  lefts: string[];
  rights: string[];
  actual: number[][];
  pinned: boolean[][];
  result: OrganizeResult;
  /** 本轮整理所依据的实际间距说明。 */
  basis: string;
  problems: string[];
  reorganizedTimes: number;
  /** 整理后是否手动改过组值（此时例外数不一定仍是最少）。 */
  edited: boolean;
  /** 非空表示正在编辑组值：actual/result 是未确认的预览，确认或恢复都基于它。 */
  editBase: EditBase | null;
}

function organizeSession(
  lefts: string[],
  rights: string[],
  actual: number[][],
  pinned: boolean[][],
  limit: number,
  basis: string,
  reorganizedTimes: number,
): Session {
  const result = organize({ lefts, rights, values: actual, pinned, groupLimit: limit });
  const problems = [...verifyResult(result, actual, pinned), ...verifyFixedMarks(result, actual, pinned)];
  return {
    lefts,
    rights,
    actual: actual.map((row) => row.slice()),
    pinned: pinned.map((row) => row.slice()),
    result,
    basis,
    problems,
    reorganizedTimes,
    edited: false,
    editBase: null,
  };
}

function syncDraftWithActual(draft: Draft, actual: number[][], lefts: string[], rights: string[]): Draft {
  const cells = draft.cells.map((row, leftIndex) =>
    row.map((cell, rightIndex) => {
      if (lefts[leftIndex] === undefined || rights[rightIndex] === undefined) return cell;
      const value = actual[leftIndex]?.[rightIndex];
      if (value === undefined) return cell;
      return { ...cell, raw: String(value) };
    }),
  );
  return { ...draft, cells };
}

export default function App() {
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [errors, setErrors] = useState<string[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [reLimitRaw, setReLimitRaw] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const organizeNow = () => {
    const outcome = parseDraft(draft);
    setErrors(outcome.errors);
    if (!outcome.project) return;
    const { lefts, rights, values, pinned, groupLimit } = outcome.project;
    setSession(
      organizeSession(lefts, rights, values, pinned, groupLimit, '按录入的实际字偶距整理', 0),
    );
    setReLimitRaw(String(groupLimit));
    setNotice(null);
  };

  const snapshotBase = (current: Session): EditBase => ({
    result: current.result,
    actual: current.actual,
    problems: current.problems,
    basis: current.basis,
    edited: current.edited,
  });

  /** 聚焦开始编辑：记下确认态，供预览回算与取消恢复。 */
  const beginGroupValueEdit = () => {
    setSession((current) =>
      current && !current.editBase ? { ...current, editBase: snapshotBase(current) } : current,
    );
  };

  /**
   * 预览（编辑中敲出合法整数）：只让「编辑开始时随组值」的字对跟着变，
   * 例外与固定的划分保持基线状态，也不回写录入矩阵。
   */
  const previewGroupValue = (groupIndex: number, rightIndex: number, value: number) => {
    setSession((current) => {
      if (!current) return current;
      const base = current.editBase ?? snapshotBase(current);
      return {
        ...current,
        actual: applyGroupValue(base.result, base.actual, groupIndex, rightIndex, value),
        // withGroupValue 保留基线的例外表与固定表，只换组值。
        result: withGroupValue(base.result, groupIndex, rightIndex, value),
        editBase: base,
      };
    });
  };

  /**
   * 确认（Enter 或失焦且整格合法）：基于编辑基线应用新组值并重算例外，
   * 只有此时「确认值等于例外值」的字对才按原规则改为随组值；
   * 录入矩阵也只在这里回写已确认的值。
   */
  const confirmGroupValue = (groupIndex: number, rightIndex: number, value: number) => {
    if (!session) return;
    const base = session.editBase ?? snapshotBase(session);
    if (value === base.result.groups[groupIndex]?.values[rightIndex]) {
      // 值未变：直接结束编辑、回到基线，不标 edited，也不回写矩阵。
      if (session.editBase) setSession({ ...session, ...base, editBase: null });
      return;
    }
    const nextActual = applyGroupValue(base.result, base.actual, groupIndex, rightIndex, value);
    const nextResult = refreshPairs(
      withGroupValue(base.result, groupIndex, rightIndex, value),
      nextActual,
      session.pinned,
    );
    setDraft((currentDraft) =>
      syncDraftWithActual(currentDraft, nextActual, session.lefts, session.rights),
    );
    setSession({
      ...session,
      actual: nextActual,
      result: nextResult,
      problems: [
        ...verifyResult(nextResult, nextActual, session.pinned),
        ...verifyFixedMarks(nextResult, nextActual, session.pinned),
      ],
      basis: '上一次整理的分组；组值已改动，实际间距已同步',
      edited: true,
      editBase: null,
    });
    setNotice(null);
  };

  /** 取消（失焦时整格非法）：恢复编辑前的组值与间距，录入矩阵不动。 */
  const cancelGroupValueEdit = () => {
    if (!session?.editBase) return;
    setSession({ ...session, ...session.editBase, editBase: null });
  };

  const reOrganize = () => {
    // 若点击本按钮时组值输入框仍在编辑，浏览器会先触发其失焦：
    // 确认（整格合法）或恢复（非法）已在本次点击前结算，这里用到的
    // session.actual 必为已确认的实际间距。
    if (!session) return;
    const limit = Number(reLimitRaw.trim());
    const max = session.lefts.length;
    if (!Number.isInteger(limit) || limit < 1 || limit > max) {
      setNotice(`分组上限须为 1–${max} 之间的整数。`);
      return;
    }
    const next = organizeSession(
      session.lefts,
      session.rights,
      session.actual,
      session.pinned,
      limit,
      '按改组值后的实际字偶距重新整理',
      session.reorganizedTimes + 1,
    );
    setDraft((currentDraft) =>
      syncDraftWithActual(currentDraft, next.actual, next.lefts, next.rights),
    );
    setSession(next);
    setNotice(
      `已再次整理：使用当前实际间距与保留的 ${next.result.fixedPairCount} 个固定标记，` +
        `例外 ${next.result.exceptionCount} 个。`,
    );
  };

  const displays: PairDisplay[] = useMemo(() => {
    if (session) return pairViewsFromResult(session.result, session.actual);
    return pairViewsFromDraft(draft);
  }, [session, draft]);

  const inspectorSubtitle = session
    ? `整理后逐对核对：${session.basis}。固定、例外、随组值三类都在样字中标注。`
    : '尚未整理：这里显示录入值。整理后同一处会显示实际间距及其归属。';

  const basisText = session
    ? `${session.basis}${session.reorganizedTimes > 0 ? `（已再次整理 ${session.reorganizedTimes} 次）` : ''}`
    : '录入值预览：留空按 0 计。';

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <p className="eyebrow">Type Designer Tool · 字偶距整理台</p>
          <h1>字偶距整理台</h1>
          <p className="lede">
            把逐对录入的字偶距整理成「左字分组 + 每组对每个右字的默认值 + 最少例外」，
            固定字对始终保留自身数值与标记。改组值后可再次整理，间距不丢、标记不丢。
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="ghost-button"
            onClick={() => {
              setDraft(sampleDraft());
              setSession(null);
              setErrors([]);
              setNotice(null);
            }}
          >
            载入示例
          </button>
          <button
            type="button"
            className="ghost-button"
            onClick={() => {
              setDraft(emptyDraft());
              setSession(null);
              setErrors([]);
              setNotice(null);
            }}
          >
            清空
          </button>
        </div>
      </header>

      <InputEditor
        draft={draft}
        onChange={(next) => {
          setDraft(next);
          setSession(null);
          setNotice(null);
          setErrors([]);
        }}
      />
      {session ? (
        <p className="input-note">
          整理结果打开时，下方分组改值会在确认后回写上面的矩阵；如需重新录入，直接修改矩阵即可退出整理视图。
        </p>
      ) : null}

      <div className="organize-bar">
        <div className="organize-copy">
          <strong>整理</strong>
          <span>
            每个左字只进一组；每组对每个右字取一个默认值；例外数取最少。
          </span>
        </div>
        <button type="button" className="primary-button" onClick={organizeNow}>
          整理字偶距
        </button>
      </div>

      {errors.length > 0 ? (
        <div className="alert error" role="alert">
          <strong>无法整理，请先修正：</strong>
          <ul>
            {errors.map((error) => <li key={error}>{error}</li>)}
          </ul>
        </div>
      ) : null}

      {session ? (
        <>
          {session.editBase ? (
            <div className="alert info" role="status">
              <strong>正在预览组值改动。</strong>
              {' '}实际间距与样字随输入即时更新，但只有编辑开始时「随组值」的字对跟着变，
              例外与固定字对保持自己的数值。按 Enter 或离开输入框时，整格是合法整数才确认
              （确认后例外才按新组值重算），否则恢复编辑前的组值与间距。
            </div>
          ) : (
            <div className={`alert ${session.problems.length === 0 ? 'ok' : 'error'}`} role="status">
              {session.problems.length === 0 ? (
                <>
                  <strong>核对通过。</strong>
                  {' '}实际间距与当前整理结果逐对一致：例外 {session.result.exceptionCount} 个、
                  固定 {session.result.fixedPairCount} 个（固定值均保留）。
                </>
              ) : (
                <>
                  <strong>核对发现问题：</strong>
                  <ul>
                    {session.problems.map((problem) => <li key={problem}>{problem}</li>)}
                  </ul>
                </>
              )}
            </div>
          )}

          <div className="reorganize-bar">
            <div className="reorganize-fields">
              <label htmlFor="re-limit">再次整理 · 左字分组上限</label>
              <input
                id="re-limit"
                type="text"
                inputMode="numeric"
                className="int-input"
                aria-label="再次整理 · 左字分组上限"
                value={reLimitRaw}
                onChange={(event) => {
                  setReLimitRaw(event.target.value);
                  setNotice(null);
                }}
              />
              <span className="hint">会使用当前实际间距，固定标记照留。</span>
            </div>
            <button type="button" className="primary-button" onClick={reOrganize}>
              再次整理
            </button>
          </div>

          {notice ? <div className="alert info" role="status">{notice}</div> : null}

          {session.edited && !session.editBase ? (
            <div className="alert info" role="status">
              已手动改组值：例外表按「当前组值 vs 实际间距」即时反映，但此时例外数
              不一定仍为最少。点「再次整理」可按当前实际间距重新求最少例外。
            </div>
          ) : null}

          <GroupTable
            result={session.result}
            edited={session.edited}
            onGroupValueEditStart={beginGroupValueEdit}
            onGroupValuePreview={previewGroupValue}
            onGroupValueCommit={confirmGroupValue}
            onGroupValueEditCancel={cancelGroupValueEdit}
          />

          <ActualMatrix session={session} />

          <ExceptionPanel result={session.result} />
        </>
      ) : null}

      <PairInspector
        displays={displays}
        title={session ? '实际间距' : '录入值'}
        subtitle={inspectorSubtitle}
        basis={basisText}
      />

      <footer className="app-footer">
        <details>
          <summary>整理规则</summary>
          <ul>
            <li>同一组内，组默认值按「让该右字例外最少」选取；票数相同取更接近 0 的整数。</li>
            <li>固定字对不参与组值选择，也不计入例外；其数值与固定标记始终保留。</li>
            <li>每个左字仅属于一组；分组数不超过上限，实际组数在同等例外数下取更少。</li>
            <li>改组值只更新「随组值」的字对；例外与固定字对保留自己的数值。</li>
            <li>
              编辑组值时即时预览（只有编辑开始时随组值的字对跟着变）；按 Enter 或离开
              输入框时整格为合法整数才确认，否则恢复编辑前的组值与间距；只有确认后的
              组值等于例外值时，该例外才改为随组值。
            </li>
            <li>再次整理以当前实际间距为准重新求最少例外，固定标记不丢失。</li>
          </ul>
        </details>
      </footer>
    </div>
  );
}

function ActualMatrix({ session }: { session: Session }) {
  const exceptionKeys = new Set(
    session.result.exceptions.map((pair) => `${pair.left}\u0000${pair.right}`),
  );
  const fixedKeys = new Set(
    session.result.fixedPairs.map((pair) => `${pair.left}\u0000${pair.right}`),
  );

  return (
    <section className="panel" aria-labelledby="actual-heading">
      <header className="panel-head">
        <h2 id="actual-heading">当前实际间距总览</h2>
        <p>改组值后此表同步更新；重新整理时也以此表为准。</p>
      </header>
      <div className="matrix-wrap">
        <table className="matrix actual-matrix">
          <caption className="sr-only">当前实际字偶距</caption>
          <thead>
            <tr>
              <th scope="col" className="corner">左 \ 右</th>
              {session.rights.map((right) => (
                <th scope="col" key={right}>{right}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {session.lefts.map((left, leftIndex) => (
              <tr key={left}>
                <th scope="row" className="row-head">{left}</th>
                {session.rights.map((right, rightIndex) => {
                  const key = `${left}\u0000${right}`;
                  const status = fixedKeys.has(key)
                    ? 'fixed'
                    : exceptionKeys.has(key)
                      ? 'exception'
                      : 'group';
                  return (
                    <td key={right} className={`actual-cell status-${status}`}>
                      <span className="actual-value">{session.actual[leftIndex][rightIndex]}</span>
                      <span className="actual-kind">
                        {status === 'fixed' ? '固定' : status === 'exception' ? '例外' : '组值'}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="legend">
        <li className="status-fixed">固定字对</li>
        <li className="status-exception">例外字对</li>
        <li className="status-group">随组值</li>
      </ul>
    </section>
  );
}
