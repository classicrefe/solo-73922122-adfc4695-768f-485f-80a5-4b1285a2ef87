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

  const changeGroupValue = (groupIndex: number, rightIndex: number, value: number) => {
    if (!session) return;
    const nextActual = applyGroupValue(
      session.result,
      session.actual,
      groupIndex,
      rightIndex,
      value,
    );
    const nextResult = refreshPairs(
      withGroupValue(session.result, groupIndex, rightIndex, value),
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
    });
    setNotice(null);
  };

  const reOrganize = () => {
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
          整理结果打开时，下方分组改值会同步回写上面的矩阵；如需重新录入，直接修改矩阵即可退出整理视图。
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

          {session.edited ? (
            <div className="alert info" role="status">
              已手动改组值：例外表按「当前组值 vs 实际间距」即时反映，但此时例外数
              不一定仍为最少。点「再次整理」可按当前实际间距重新求最少例外。
            </div>
          ) : null}

          <GroupTable
            result={session.result}
            edited={session.edited}
            onGroupValueChange={changeGroupValue}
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
