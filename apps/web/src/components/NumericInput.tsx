'use client';
import { useLayoutEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { formatNumericInput, formatNumericInputForEditing, normalizeNumericInput } from '@/lib/number-input';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'inputMode'> & {
  value: string;
  onValueChange: (value: string) => void;
  allowDecimal?: boolean;
  maximumFractionDigits?: number;
  inputMode?: 'numeric' | 'decimal';
};

export default function NumericInput({
  value,
  onValueChange,
  allowDecimal = true,
  maximumFractionDigits = 6,
  inputMode,
  onBlur: onBlurProp,
  ...props
}: Props) {
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingSelection = useRef<{ start: number; end: number } | null>(null);

  useLayoutEffect(() => {
    const selection = pendingSelection.current;
    if (!selection || !inputRef.current) return;
    inputRef.current.setSelectionRange(selection.start, selection.end);
    pendingSelection.current = null;
  }, [value]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const inputValue = event.currentTarget.value;
    const selectionStart = event.currentTarget.selectionStart ?? inputValue.length;
    const selectionEnd = event.currentTarget.selectionEnd ?? selectionStart;
    const nextValue = normalizeNumericInput(inputValue, allowDecimal);
    const nextDisplay = formatNumericInputForEditing(nextValue, allowDecimal);
    const mapSelection = (position: number) => {
      const digitsBefore = (inputValue.slice(0, position).match(/\d/g) ?? []).length;
      const decimalBefore = allowDecimal && /[.,]/.test(inputValue.slice(0, position));
      let nextPosition = 0;
      let digits = 0;
      while (nextPosition < nextDisplay.length && digits < digitsBefore) {
        if (/\d/.test(nextDisplay[nextPosition])) digits++;
        nextPosition++;
      }
      const decimalIndex = nextDisplay.indexOf(',');
      if (decimalBefore && decimalIndex >= 0 && nextPosition <= decimalIndex) nextPosition = decimalIndex + 1;
      else if (!decimalBefore && decimalIndex >= 0 && nextPosition > decimalIndex) nextPosition = decimalIndex;
      return nextPosition;
    };

    pendingSelection.current = { start: mapSelection(selectionStart), end: mapSelection(selectionEnd) };
    onValueChange(nextValue);
  };

  return (
    <input
      {...props}
      ref={inputRef}
      type="text"
      inputMode={inputMode ?? (allowDecimal ? 'decimal' : 'numeric')}
      value={focused ? formatNumericInputForEditing(value, allowDecimal) : formatNumericInput(value, allowDecimal, maximumFractionDigits)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        setFocused(false);
        onBlurProp?.(event);
      }}
      onChange={handleChange}
    />
  );
}
