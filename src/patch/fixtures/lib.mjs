// Synthetic patches for the engine tests. Each one owns an anchor word.
const anchored = (anchor, src) => {
  if (src.includes(`${anchor}_DONE`)) return src;
  return src.includes(`${anchor}_TODO`) ? src.replace(`${anchor}_TODO`, `${anchor}_DONE`) : null;
};

export function addA(src) {
  return anchored("A", src);
}
export function addB(src) {
  return anchored("B", src);
}
export function addC(src) {
  return anchored("C", src);
}
export function missing(src) {
  return anchored("MISSING", src);
}
export function boom(src) {
  if (src.includes("BOOM")) throw new Error("kaboom\nsecond line");
  return null;
}
// Reads the resolver, to show ctx.imported reaches patches.
export function useImports(src, ctx) {
  return src.includes("IMPORTER") ? `${src}/*${ctx.imported(src, () => true).join(",")}*/` : null;
}
