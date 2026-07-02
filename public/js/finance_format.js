function pad2(value) {
  return String(value).padStart(2, '0');
}

function normalize_cents(value) {
  if (typeof value === 'string' && /^-?\$/.test(value.trim())) {
    return Math.round(Number(value.replace(/[$,]/g, '')) * 100) || 0;
  }
  return Number(value) || 0;
}

export function format_currency_cents(cents, { cents: show_cents = true } = {}) {
  const amount = normalize_cents(cents);
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (!show_cents) {
    return `${sign}$${Math.round(abs / 100).toLocaleString('en-US')}`;
  }
  return `${sign}$${Math.floor(abs / 100).toLocaleString('en-US')}.${pad2(abs % 100)}`;
}

export function format_signed_currency_cents(cents, options = {}) {
  const amount = normalize_cents(cents);
  if (amount > 0) return `+${format_currency_cents(amount, options)}`;
  if (amount < 0) return `-${format_currency_cents(Math.abs(amount), options)}`;
  return format_currency_cents(0, options);
}

export function format_savings_balance_cents(cents) {
  return format_currency_cents(cents, { cents: false });
}

export function format_signed_savings_balance_cents(cents) {
  return format_signed_currency_cents(cents, { cents: false });
}
