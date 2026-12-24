export type SarRoundingMode = 'CEIL_INT' | 'NEAREST_HALF' | 'NEAREST_INT' | 'EXACT_2';

const FLOAT_EPSILON = 1e-9;

/**
 * Converts a Yemeni Rial (YER) amount to Saudi Rial (SAR) using the configured
 * exchange rate (how many YER equal 1 SAR). Guards against floating-point noise
 * so exact divisions like 1400 / 140 stay 10 instead of ceiling to 11.
 */
export function convertYerToSar(
  amountYer: number,
  exchangeRateYerPerSar: number,
  roundingMode: SarRoundingMode = 'CEIL_INT'
): number {
  if (!Number.isFinite(amountYer) || amountYer <= 0) {
    return 0;
  }
  if (!Number.isFinite(exchangeRateYerPerSar) || exchangeRateYerPerSar <= 0) {
    throw new Error('Exchange rate must be a positive number');
  }

  const raw = amountYer / exchangeRateYerPerSar;
  // Normalize near-integer/near-decimal floating noise before rounding.
  const stabilized = Math.round(raw * 1e6) / 1e6;

  switch (roundingMode) {
    case 'CEIL_INT': {
      return Math.ceil(stabilized - FLOAT_EPSILON);
    }
    case 'NEAREST_INT': {
      return Math.round(stabilized);
    }
    case 'NEAREST_HALF': {
      return Math.round(stabilized * 2) / 2;
    }
    case 'EXACT_2': {
      return Math.round((stabilized + FLOAT_EPSILON) * 100) / 100;
    }
    default: {
      return Math.ceil(stabilized - FLOAT_EPSILON);
    }
  }
}

export function formatYer(amount: number, label = 'ر.ي'): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(safe)} ${label}`;
}

export function formatSar(amount: number, label = 'ر.س', roundingMode: SarRoundingMode = 'CEIL_INT'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const maxDigits = roundingMode === 'CEIL_INT' || roundingMode === 'NEAREST_INT' ? 0 : 2;
  const minDigits = roundingMode === 'EXACT_2' ? 2 : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: minDigits,
    maximumFractionDigits: maxDigits,
  }).format(safe);
  return `${formatted} ${label}`;
}

export const SAR_ROUNDING_LABELS: Record<SarRoundingMode, string> = {
  CEIL_INT: 'تقريب لأعلى إلى ريال صحيح (افتراضي)',
  NEAREST_HALF: 'تقريب لأقرب نصف ريال (0.5)',
  NEAREST_INT: 'تقريب لأقرب ريال صحيح',
  EXACT_2: 'بدقة منزلتين عشريتين بدون تقريب',
};
