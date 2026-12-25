export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatINRSigned(amount: number, type: 'expense' | 'income' | 'saving'): string {
  const formatted = formatINR(Math.abs(amount));
  if (type === 'income') return `+${formatted}`;
  if (type === 'saving') return `${formatted}`;
  return `−${formatted}`;
}

export function clampPercent(value: number, max: number): number {
  if (!Number.isFinite(max) || max <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((value / max) * 100)));
}

export function currentTimeLabel(): string {
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date());
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function computeFutureValueSIP(
  monthlyAmount: number,
  annualRatePercent: number,
  years: number
): { invested: number; futureValue: number; estimatedGain: number } {
  const months = years * 12;
  const r = annualRatePercent / 100 / 12;
  const invested = monthlyAmount * months;
  if (r === 0) {
    return { invested, futureValue: invested, estimatedGain: 0 };
  }
  const fv = monthlyAmount * ((Math.pow(1 + r, months) - 1) / r) * (1 + r);
  const futureValue = Math.round(fv);
  return {
    invested,
    futureValue,
    estimatedGain: Math.max(0, futureValue - invested),
  };
}

export function computeInflationValue(amount: number, inflationPercent: number, years: number): number {
  return Math.round(amount / Math.pow(1 + inflationPercent / 100, years));
}
