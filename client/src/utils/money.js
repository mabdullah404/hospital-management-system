export function formatMinorMoney(amountMinor, currencyCode = 'USD', minorUnitDigits = 2) {
  const safeMinor = Number.isInteger(amountMinor) ? amountMinor : Number(amountMinor || 0);
  const digits = [0, 2, 3].includes(Number(minorUnitDigits)) ? Number(minorUnitDigits) : 2;
  const divisor = 10 ** digits;
  return `${currencyCode || 'USD'} ${(safeMinor / divisor).toFixed(digits)}`;
}
