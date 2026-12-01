// Next document number.
// INV-2026-0042 -> INV-2026-0043   (keeps zero padding)
// INV-2026-0099 -> INV-2026-0100
// Q-9999        -> Q-10000         (grows when the padding runs out)
// ACME          -> ACME-2          (no trailing number: this one counts as the first)
// Only the trailing run of digits changes, so the year in INV-2026-A stays put: INV-2026-A-2.

export function nextNumber(id) {
  if (typeof id !== 'string' || !id.trim()) throw new Error('next-number needs a document number, e.g. INV-2026-0042');
  const text = id.trim();
  const m = /^(.*?)(\d+)$/.exec(text);
  if (!m) {
    const sep = /[-_/.\s]$/.test(text) ? '' : '-';
    return `${text}${sep}2`;
  }
  const [, prefix, digits] = m;
  const next = (BigInt(digits) + 1n).toString();
  return prefix + next.padStart(digits.length, '0');
}
