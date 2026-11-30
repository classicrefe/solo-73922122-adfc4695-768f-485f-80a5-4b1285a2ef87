export type PairStatus = 'fixed' | 'exception' | 'group' | 'plain';

const STATUS_LABEL: Record<PairStatus, string> = {
  fixed: '固定字对',
  exception: '例外',
  group: '随组值',
  plain: '待整理',
};

interface PairPreviewProps {
  left: string;
  right: string;
  value: number;
  status: PairStatus;
  detail: string;
  context?: string;
}

export default function PairPreview({
  left,
  right,
  value,
  status,
  detail,
  context,
}: PairPreviewProps) {
  const gap = Math.max(-52, Math.min(72, value * 0.55));

  return (
    <figure className={`pair-preview status-${status}`}>
      <div className="preview-frame">
        <div className="preview-baseline" aria-hidden="true" />
        <div className="preview-glyphs">
          <span className="preview-glyph">{left}</span>
          <span
            className="preview-glyph preview-glyph-right"
            style={{ marginLeft: `${gap}px` }}
          >
            {right}
          </span>
        </div>
        <span className="preview-tag">{STATUS_LABEL[status]}</span>
      </div>
      <figcaption>
        <div className="preview-pair">
          <span className="preview-letters">
            {left}
            <span className="times">×</span>
            {right}
          </span>
          <span className="preview-value">
            实际间距 <b>{value}</b>
          </span>
        </div>
        <p className="preview-detail">{detail}</p>
        {context ? <p className="preview-context">{context}</p> : null}
        <p className="preview-note">样字按数值示意放大，负值收紧、正值放宽。</p>
      </figcaption>
    </figure>
  );
}
