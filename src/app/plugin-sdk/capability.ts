/**
 * Capabilities are the typed contracts a plugin exposes to the platform.
 *
 * A consumer sees the contract, never the provider's service, store or
 * components. The optional `__type` marker exists only so two capabilities
 * with different shapes are not interchangeable in TypeScript.
 */
export interface CapabilityRef<T> {
  readonly id: string;
  /** Bump on a breaking change of the contract. Consumers require an exact version. */
  readonly version: number;
  /** Type-only marker. Never read at runtime. */
  readonly __type?: T;
}

/** A capability value together with the plugin that provided it. */
export interface Provided<T> {
  readonly pluginId: string;
  readonly value: T;
}

/** Declares a capability contract. Call once, at module level, in the SDK. */
export function createCapability<T>(id: string, version = 1): CapabilityRef<T> {
  return { id, version };
}
