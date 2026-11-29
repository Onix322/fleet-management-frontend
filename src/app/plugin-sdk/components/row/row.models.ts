/**
 * One column of a themed SDK row.
 *
 * The SDK does not know where the data came from: the consumer formats the
 * strings and passes them in. Domain types never reach the SDK.
 */
export interface RowCell {
  /** Main, emphasised line of the cell. */
  primary: string;
  /** Optional muted second line (VIN, message, ...). */
  secondary?: string;
  /** Aligns the cell to the end of the row. Used for numbers and actions. */
  align?: 'start' | 'end';
  /** Shows the expand affordance next to the primary text. */
  chevron?: boolean;
}
