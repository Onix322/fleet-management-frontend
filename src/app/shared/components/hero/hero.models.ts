/**
 * One text-only KPI shown in the dashboard hero.
 *
 * The hero does not know where the value came from; the dashboard resolves
 * it from the plugin summaries.
 */
export interface KpiItem {
  label: string;
  value: number | string;
  unit?: string;
  /** How many decimals are displayed for numeric values. Defaults to 0. */
  decimals?: number;
}
