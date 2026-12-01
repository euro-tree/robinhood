export const cents = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

export const precision = (value: number, digits = 8): number => {
  const scale = 10 ** digits;
  return Math.round((value + Number.EPSILON) * scale) / scale;
};

export const currency = (value: number, compact = false): string =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: 2,
  }).format(value);

export const quantityFormat = (value: number): string =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }).format(value);

export const percent = (value: number): string =>
  `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;

export const signedCurrency = (value: number): string =>
  `${value > 0 ? '+' : value < 0 ? '−' : ''}${currency(Math.abs(value))}`;
