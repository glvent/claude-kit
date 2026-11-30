// `react/jsx-runtime` inside the bundle. The host has one function for both
// `jsx` and `jsxs`.
type Jsx = (type: unknown, props: unknown, key?: unknown) => unknown;

const H = (globalThis as unknown as { __veneerHost: { jsx: Jsx; jsxs: Jsx; Fragment: unknown } }).__veneerHost;

export const jsx: Jsx = (type, props, key) => H.jsx(type, props, key);
export const jsxs: Jsx = (type, props, key) => H.jsxs(type, props, key);
export const Fragment: unknown = H.Fragment;
