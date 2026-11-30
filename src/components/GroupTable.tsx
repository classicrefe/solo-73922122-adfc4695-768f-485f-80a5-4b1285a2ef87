import type { OrganizeResult } from '../lib/optimizer';
import IntInput from './IntInput';

interface Props {
  result: OrganizeResult;
  edited: boolean;
  /** 聚焦某个组值输入框、开始一次编辑。 */
  onGroupValueEditStart: () => void;
  /** 编辑中敲出合法整数：即时预览（未确认）。 */
  onGroupValuePreview: (groupIndex: number, rightIndex: number, value: number) => void;
  /** Enter 或失焦且整格合法：确认该组值。 */
  onGroupValueCommit: (groupIndex: number, rightIndex: number, value: number) => void;
  /** 失焦时整格非法：放弃本次编辑。 */
  onGroupValueEditCancel: () => void;
}

export default function GroupTable({
  result,
  edited,
  onGroupValueEditStart,
  onGroupValuePreview,
  onGroupValueCommit,
  onGroupValueEditCancel,
}: Props) {
  return (
    <section className="panel" aria-labelledby="groups-heading">
      <header className="panel-head">
        <h2 id="groups-heading">二 · 分组、组值与例外</h2>
        <p>
          上限 {result.groupLimit} 组，实际用了 <b>{result.groups.length}</b> 组；
          非固定字对的例外 <b>{result.exceptionCount}</b> 个
          {edited ? '（手动改值后不再保证最少）' : '（已为最少）'}，
          固定字对 <b>{result.fixedPairCount}</b> 个。
          编辑组值时实际间距即时预览，按 Enter 或离开输入框确认。
        </p>
      </header>

      <div className="groups">
        {result.groups.map((group, groupIndex) => {
          const memberSet = new Set(group.members);
          const groupExceptions = result.exceptions.filter(
            (pair) => pair.groupIndex === groupIndex,
          );
          const groupFixed = result.fixedPairs.filter((pair) =>
            memberSet.has(pair.left),
          );

          return (
            <article className="group-card" key={groupIndex}>
              <header className="group-head">
                <h3>
                  第 {groupIndex + 1} 组
                  <span className="group-count">{group.members.length} 个左字</span>
                </h3>
                <ul className="member-list" aria-label={`第 ${groupIndex + 1} 组成员`}>
                  {group.members.map((member) => (
                    <li key={member}>{member}</li>
                  ))}
                </ul>
              </header>

              <table className="group-values">
                <caption>组默认值</caption>
                <thead>
                  <tr>
                    <th scope="col">右字</th>
                    <th scope="col">组值</th>
                    <th scope="col">例外</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rights.map((right, rightIndex) => {
                    const exceptions = groupExceptions.filter(
                      (pair) => pair.right === right,
                    );
                    return (
                      <tr key={right}>
                        <th scope="row">{right}</th>
                        <td>
                          <IntInput
                            label={`第 ${groupIndex + 1} 组 × ${right} 组默认值`}
                            value={group.values[rightIndex]}
                            onEditStart={onGroupValueEditStart}
                            onPreview={(value) =>
                              onGroupValuePreview(groupIndex, rightIndex, value)
                            }
                            onCommit={(value) =>
                              onGroupValueCommit(groupIndex, rightIndex, value)
                            }
                            onCancel={onGroupValueEditCancel}
                          />
                        </td>
                        <td className="exception-cell">
                          {exceptions.length === 0 ? (
                            <span className="muted">—</span>
                          ) : (
                            <ul className="exception-list">
                              {exceptions.map((pair) => (
                                <li key={pair.left}>
                                  {pair.left}
                                  <span className="times">×</span>
                                  {pair.right}
                                  <b>{pair.value}</b>
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="group-fixed">
                <h4>固定字对（保留自身数值与固定标记）</h4>
                {groupFixed.length === 0 ? (
                  <p className="muted">本组没有固定字对。</p>
                ) : (
                  <ul>
                    {groupFixed.map((pair) => (
                      <li key={`${pair.left}-${pair.right}`}>
                        {pair.left}
                        <span className="times">×</span>
                        {pair.right}
                        <b>{pair.value}</b>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
