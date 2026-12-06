/** Control types supported by the SDK input field. */
export type InputFieldType =
  | 'text'
  | 'date'
  | 'number'
  | 'email'
  | 'tel'
  | 'password'
  | 'search';

/** One option of an SDK select field. */
export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}
