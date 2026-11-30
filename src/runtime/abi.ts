/**
 * The contract between the runtime in the binary and the bundle on disk:
 * `RuntimeApi`, and what the runtime passes to each slot kind. Bump it when
 * either changes; a bundle with another number is not loaded.
 */
export const ABI = 1;
