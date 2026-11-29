import { Signal } from '@angular/core';
import { createCapability } from './capability';
import {Subscription, Unsubscribable} from 'rxjs';

export type SummaryTone = 'neutral' | 'positive' | 'warning' | 'danger';

/** One number a plugin wants other plugins to see on a dashboard. */
export interface SummaryMetric {
  /** Stable identifier, e.g. "fleet.total". Lets consumers read one value by key. */
  key: string;
  label: string;
  value: number | string;
  unit?: string;
  tone?: SummaryTone;
}

/** A self-describing summary that does not leak the plugin's internal models. */
export interface PluginSummary {
  title: string;
  icon: string;
  /** Plugin route the platform can link to. The consumer never builds this route. */
  route: string;
  /** Optional line shown when the plugin has no metrics to publish yet. */
  note?: string;
  metrics: readonly SummaryMetric[];
  /** Timestamp of the data the summary was built from; drives update animations. */
  updatedAt: number;
}

/**
 * The contract a plugin implements to be summarised by another plugin.
 * It is a read-only projection: no consumer can mutate the plugin's data.
 */
export interface SummaryProvider {
  readonly loading: Signal<boolean>;
  readonly version: Signal<number>;
  readonly summary: Signal<PluginSummary | null>;
  /** Called by the consumer on page entry, so data is fetched lazily. */
  ensureLoaded(): void;
  refresh(): Unsubscribable;
}

export const SUMMARY_CAPABILITY = createCapability<SummaryProvider>('platform.summary', 1);

/** Reads one metric out of an aggregated summary list, without knowing its owner. */
export function findSummaryMetric(
  summaries: readonly { value: SummaryProvider }[],
  key: string,
): SummaryMetric | undefined {
  for (const { value } of summaries) {
    const metric = value.summary()?.metrics.find((item) => item.key === key);
    if (metric) {
      return metric;
    }
  }
  return undefined;
}
