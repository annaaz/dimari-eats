import { parseDecimal } from '@dimari/domain';

export function normalizeNumericInput(value: string, allowDecimal: boolean): string {
  const clean = value.replace(/[^\d.,]/g, '');
  if (!allowDecimal) return clean.replace(/[.,]/g, '');

  const comma = clean.lastIndexOf(',');
  const dot = clean.lastIndexOf('.');
  if (comma < 0 && dot >= 0 && /^\d{1,3}(?:\.\d{3})+$/.test(clean)) {
    return clean.replace(/\./g, '');
  }
  if (comma >= 0 && dot >= 0) {
    const decimalSeparator = comma > dot ? ',' : '.';
    const withoutGrouping = decimalSeparator === ','
      ? clean.replace(/\./g, '')
      : clean.replace(/,/g, '');
    const decimalIndex = withoutGrouping.lastIndexOf(decimalSeparator);
    return withoutGrouping.slice(0, decimalIndex).replace(/[.,]/g, '') +
      decimalSeparator +
      withoutGrouping.slice(decimalIndex + 1).replace(/[.,]/g, '');
  }

  const decimalSeparator = comma >= 0 ? ',' : dot >= 0 ? '.' : '';
  if (!decimalSeparator) return clean;
  const decimalIndex = clean.lastIndexOf(decimalSeparator);
  return clean.slice(0, decimalIndex).replace(/[.,]/g, '') +
    decimalSeparator +
    clean.slice(decimalIndex + 1).replace(/[.,]/g, '');
}

export function formatNumericInputForEditing(value: string, allowDecimal: boolean): string {
  const clean = value.replace(/[^\d.,]/g, '');
  const decimalIndex = allowDecimal ? Math.max(clean.lastIndexOf(','), clean.lastIndexOf('.')) : -1;
  const integerPart = (decimalIndex >= 0 ? clean.slice(0, decimalIndex) : clean).replace(/[.,]/g, '');
  const formattedInteger = integerPart
    ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Number(integerPart))
    : '';
  if (decimalIndex < 0) return formattedInteger;
  const fraction = clean.slice(decimalIndex + 1).replace(/[.,]/g, '');
  return `${formattedInteger},${fraction}`;
}

export function formatNumericInput(value: string, allowDecimal: boolean, maximumFractionDigits = 6): string {
  if (!value.trim()) return '';
  const number = parseDecimal(value);
  if (!Number.isFinite(number)) return value;
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: allowDecimal ? maximumFractionDigits : 0,
  }).format(number);
}
