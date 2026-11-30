import { useState } from 'react';

interface IntInputProps {
  value: number;
  onCommit: (value: number) => void;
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
 * 整数输入：输入合法整数即提交；正在编辑时保留原文，失焦后回退到
 * 最近一次有效值，避免把半截输入（如「-」）当成 0。
 */
export default function IntInput({
  value,
  onCommit,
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
      }}
      onBlur={() => {
        setEditing(false);
        setRaw(String(value));
      }}
      onChange={(event) => {
        const text = event.target.value;
        setRaw(text);
        const parsed = parse(text);
        if (parsed !== null) onCommit(parsed);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}
