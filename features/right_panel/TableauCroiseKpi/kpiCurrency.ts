/**
 * Resolves the display currency dynamically from the KPI payload or ERP adapter metadata
 * (populated by the backend from `Devise par défaut` / adapter rules). Never hardcodes TND.
 */
export function resolveKpiCurrency(agentData?: any, payload?: any): string {
  const raw =
    payload?.currency ||
    payload?.summary?.currency ||
    agentData?._currency ||
    agentData?._meta?.currency ||
    '';
  return String(raw).trim();
}

export function formatKpiAmount(
  val: unknown,
  currency: string,
  fractionDigits = 2
): string {
  const num = Number(val);
  const safe = Number.isFinite(num) ? num : 0;
  const formatted = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(safe);
  return currency ? `${formatted} ${currency}` : formatted;
}
