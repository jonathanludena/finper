/** Parse a user-typed amount string to a number.
 *  Accepts: "1111.23", "1.111,23", "1111,23", "1111"
 *  Rejects gracefully (returns 0) on empty or non-numeric input.
 */
export function parseAmount(raw: string): number {
  // Strip currency symbols and whitespace
  let s = raw.trim().replace(/[$\s]/g, '');
  if (!s) return 0;

  // Detect Ecuador format "1.111,23" — dot as thousands, comma as decimal
  // If both separators present and comma comes last → it's the decimal separator
  const dotIdx = s.lastIndexOf('.');
  const commaIdx = s.lastIndexOf(',');

  if (commaIdx > dotIdx) {
    // comma is decimal separator → strip dots (thousands), replace comma with dot
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    // dot is decimal separator → strip commas (thousands)
    s = s.replace(/,/g, '');
  }

  const n = parseFloat(s);
  return isFinite(n) && n >= 0 ? n : 0;
}

/** Format a number as Ecuador currency (e.g. 1111.23 → "1.111,23") */
export function formatAmount(n: number): string {
  return n.toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Format a percentage (e.g. 15.6 → "15,60") — no thousands separator */
export function formatPercent(n: number): string {
  return n.toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

type FormatType = 'amount' | 'percent';

/** Wire focus/blur behavior on a text input:
 *  - focus: show raw number ("1111.23") so the user can edit cleanly
 *  - blur:  show formatted value ("1.111,23") and dispatch 'change' for listeners
 */
export function addFormatBehavior(input: HTMLInputElement, type: FormatType = 'amount'): void {
  const format = type === 'percent' ? formatPercent : formatAmount;

  input.addEventListener('focus', () => {
    const n = parseAmount(input.value);
    input.value = n === 0 ? '' : String(n);
  });

  input.addEventListener('blur', () => {
    const n = parseAmount(input.value);
    input.value = n > 0 ? format(n) : '';
    // Notify listeners that the parsed value changed
    input.dispatchEvent(new Event('formatted-value-changed', { bubbles: true }));
  });
}

/** Initialize a text input with a pre-loaded numeric value */
export function initAmountInput(input: HTMLInputElement, value: number, type: FormatType = 'amount'): void {
  const format = type === 'percent' ? formatPercent : formatAmount;
  input.value = value > 0 ? format(value) : '';
  addFormatBehavior(input, type);
}
