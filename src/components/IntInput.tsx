import { useState } from 'react';

interface IntInputProps {
  value: number;
  /** 编辑中每敲出一个合法整数时调用（即时预览，尚未确认）。 */
  onPreview?: (value: number) => void;
  /** 按 Enter 或失焦时整格是合法整数：确认该值。 */
  onCommit: (value: number) => void;
  /** 失焦时整格不是合法整数：放弃本次编辑，恢复编辑前的值。 */
  onCancel?: () => void;
  /** 聚焦、开始一次编辑时调用。 */
  onEditStart?: () => void;
  label: string;
  className?: string;
}

const INTEGER_PATTERN = /^[+-]?\d+$/;

function parse(text: string): number | null {
  const trimmed = text.trim();
  if (!INTEGER_PATTERN.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * 整数输入：编辑中敲出合法整数只发预览，不写确认值；按 Enter 或失焦时
 * 整格合法才确认，否则放弃改动、恢复编辑前的值。这样逐字输入
 * （如 -40 → -450 中途经过 -45）不会被当成一次次确认。
 */
export default function IntInput({
  value,
  onPreview,
  onCommit,
  onCancel,
  onEditStart,
  label,
  className,
}: IntInputProps) {
  const [raw, setRaw] = useState(String(value));
  const [editing, setEditing] = useState(false);

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={label}
      className={className ?? 'int-input'}
      value={editing ? raw : String(value)}
      onFocus={() => {
        setEditing(true);
        setRaw(String(value));
        onEditStart?.();
      }}
      onBlur={() => {
        setEditing(false);
        const parsed = parse(raw);
        if (parsed !== null) onCommit(parsed);
        else onCancel?.();
      }}
      onChange={(event) => {
        const text = event.target.value;
        setRaw(text);
        const parsed = parse(text);
        if (parsed !== null) onPreview?.(parsed);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}
