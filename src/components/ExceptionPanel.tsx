import type { OrganizeResult } from '../lib/optimizer';

interface Props {
  result: OrganizeResult;
}

export default function ExceptionPanel({ result }: Props) {
  return (
    <section className="panel" aria-labelledby="exceptions-heading">
      <header className="panel-head">
        <h2 id="exceptions-heading">例外与固定字对</h2>
        <p>
          例外字对继续使用自身数值，不随组值变化；固定字对同样保留自身数值，
          即使与组值相同也不会被合并。
        </p>
      </header>

      <div className="two-col">
        <div>
          <h3 className="subhead">例外 <span className="count">{result.exceptions.length}</span></h3>
          {result.exceptions.length === 0 ? (
            <p className="empty-state">无需例外：所有非固定字对都等于所在组的组值。</p>
          ) : (
            <table className="flat-table">
              <thead>
                <tr>
                  <th scope="col">字对</th>
                  <th scope="col">组</th>
                  <th scope="col">组值</th>
                  <th scope="col">自己</th>
                </tr>
              </thead>
              <tbody>
                {result.exceptions.map((pair) => {
                  const group = result.groups[pair.groupIndex];
                  const rightIndex = result.rights.indexOf(pair.right);
                  return (
                    <tr key={`${pair.left}-${pair.right}`}>
                      <th scope="row">
                        {pair.left}
                        <span className="times">×</span>
                        {pair.right}
                      </th>
                      <td>第 {pair.groupIndex + 1} 组</td>
                      <td>{group.values[rightIndex]}</td>
                      <td><b>{pair.value}</b></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div>
          <h3 className="subhead">固定 <span className="count">{result.fixedPairs.length}</span></h3>
          {result.fixedPairs.length === 0 ? (
            <p className="empty-state">目前没有标记为固定的字对。</p>
          ) : (
            <table className="flat-table">
              <thead>
                <tr>
                  <th scope="col">字对</th>
                  <th scope="col">组</th>
                  <th scope="col">组值</th>
                  <th scope="col">固定值</th>
                </tr>
              </thead>
              <tbody>
                {result.fixedPairs.map((pair) => {
                  const group = result.groups[pair.groupIndex];
                  const rightIndex = result.rights.indexOf(pair.right);
                  const same = group.values[rightIndex] === pair.value;
                  return (
                    <tr key={`${pair.left}-${pair.right}`} className={same ? 'same-as-group' : ''}>
                      <th scope="row">
                        {pair.left}
                        <span className="times">×</span>
                        {pair.right}
                        <span className="pin-badge">固定</span>
                      </th>
                      <td>第 {pair.groupIndex + 1} 组</td>
                      <td>{group.values[rightIndex]}</td>
                      <td>
                        <b>{pair.value}</b>
                        {same ? <span className="muted">（同组值，仍保留）</span> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
