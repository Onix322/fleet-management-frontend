import type { RowCell } from '../row/row.models';

/**
 * Data for a themed expandable row.
 *
 * The SDK only renders what the consumer formats: no domain type is involved,
 * so a plugin can feed fleet, report or any other data into the same layout.
 */
export interface ExpandableRowModel {
  /** Summary cells shown while collapsed. */
  cells: readonly RowCell[];
  /** Detail heading, shown only when expanded. */
  title: string;
  /** Muted line under the heading. */
  subtitle?: string;
  /** Emphasised detail value. */
  meta?: string;
  /** Muted detail value rendered next to {@link meta}. */
  metaDetail?: string;
  /** Small note under the detail values. */
  note?: string;
  /** State label shown inside the expanded panel. */
  statusLabel?: string;
  /** Optional thumbnail shown in the collapsed row, before the cells. */
  thumbnail?: string;
  /** Accessible description of the collapsed thumbnail. */
  thumbnailAlt?: string;
  /** Media shown in the expanded panel. */
  images?: readonly string[];
}
