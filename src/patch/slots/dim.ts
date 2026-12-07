// A dimmed screen: the selection overlay, which repaints cell styles after
// each frame, also dims every cell while the slot says so, the gutters and
// other noSelect cells too. Only a box the value names keeps its look.
import type { Feature } from "../../types.ts";
import { one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);

const DIM = '__claudeSkin.value("screen.dim",!1,{})';

/** Faint SGR as the style pool's code objects hold it. */
const FAINT = '{type:"ansi",code:"\\x1b[2m",endCode:"\\x1b[22m"}';

/**
 * Code that dims every row of `screen` through the row painter `paintRow`,
 * in a function of its own so no name in it hides one of the bundle's.
 * Each style's dimmed twin is cached per pool generation and per value. A
 * function value maps a style's codes to its dimmed codes; any other true
 * value adds faint. A style that is already a dimmed twin stays as it is.
 * The row painter skips noSelect cells, so the screen's noSelect map is
 * swapped for an empty one while it paints. The kept box's cells come from
 * its node's last layout, in screen cells; without one, every cell dims.
 * An image's placeholder cells (U+10EEEE) keep their style, since their
 * color is the image's id. A function value's `snap(screen, pool)` sees each
 * frame first, before any cell dims.
 */
const dimAll = (screen: string, paintRow: string): string =>
  `let __csD=${DIM};if(__csD)((S,R)=>{let p=this.stylePool,c=this.__csDim;if(!c||c.g!==p.generation||c.d!==__csD)c=this.__csDim={g:p.generation,d:__csD,m:new Map,o:new Set};` +
  `let f=(i)=>{let r=c.m.get(i);if(r===void 0){let s=p.get(i)??[];` +
  `r=c.o.has(i)?i:typeof __csD==="function"?p.intern(__csD(s)):s.some((x)=>x.code==="\\x1b[2m")?i:p.intern([...s,${FAINT}]);c.m.set(i,r);c.o.add(r)}return r};` +
  `if(typeof __csD==="function")try{__csD.snap?.(S,p)}catch{}` +
  `let k=typeof __csD==="function"&&__csD.keep?.(),L=k&&k.cachedLayout,x0=L?Math.floor(L.x):0,x1=L?Math.ceil(L.x+L.width):0,y0=L?Math.floor(L.y):0,y1=L?Math.ceil(L.y+L.height):0;` +
  `let C=S.cells,P=S.charPool,q=C&&P?(i)=>{let h=P.get(C[i<<1]);return typeof h==="string"&&h.codePointAt(0)===0x10EEEE}:null;` +
  `let G=(r,a,b)=>{if(q){let s=a;for(let x=a;x<b;x++)if(q(r*S.width+x)){if(x>s)R(S,r,s,x,f);s=x+1}a=s}if(b>a)R(S,r,a,b,f)};` +
  `let z=S.noSelect;if(z)S.noSelect=c.z&&c.z.length===z.length?c.z:c.z=new z.constructor(z.length);` +
  `try{for(let r=0;r<S.height;r++)if(r>=y0&&r<y1){G(r,0,x0);G(r,x1,S.width)}else G(r,0,S.width)}finally{if(z)S.noSelect=z}})(${screen},${paintRow});`;

/**
 * `value` slot `screen.dim`, no context: true turns every cell of the
 * fullscreen layout faint, and a function `(codes) => codes` restyles each
 * one: it gets a style's SGR code objects (`{type, code, endCode}`) and
 * returns the dimmed style's. A function may carry `keep()`, which returns
 * the engine node of a box (a Box's `ref`) whose cells keep their look, or
 * null, and `snap(screen, pool)`, which reads each frame (its `cells`,
 * `charPool` and `width`, and the style pool's `get`) before it dims. Keep
 * the function one value while the screen stays dim: a new one
 * restarts its cache of dimmed styles. Stock is false. The overlay counts as active
 * and repaints in full while it holds, and the change of state clears the
 * last frame, so no cell keeps a stale style.
 */
export function slotScreenDim(src: string): string | null {
  if (src.includes('"screen.dim"')) return src;
  if (!src.includes("this.prevOverlaySig") || !src.includes("hoverLinkAt(")) return null;

  const row = one(src, re(`(ID)\\(ID,ID,ID,ID\\+ID,\\(ID\\)=>ID\\.withInverse\\(ID\\)\\)`), "search highlight row painter");
  const sig = one(src, re("\\|\\$\\{this\\.litMark\\}`,"), "overlay signature");
  const active = one(src, re("isActive\\(\\)\\{let\\{anchor:ID,focus:ID\\}=this\\.selection,ID=this\\.searchPositions;return "), "overlay isActive");
  const start = one(src, re("paint\\((ID),ID,ID\\)\\{(?=if\\(this\\.hoveredLink!==void 0)"), "overlay paint");
  const end = one(src, re("return (ID)\\|\\|(ID)\\}(?=hoverLinkAt\\()"), "overlay paint return");
  if (!row || !sig || !active || !start || !end) return null;

  const edits: [number, number, string][] = [
    [sig.index as number, sig[0].length, `|\${this.litMark}|\${${DIM}}\`,`],
    [active.index as number, active[0].length, `${active[0]}${DIM}||`],
    [start.index as number, start[0].length, `${start[0]}${dimAll(start[1] as string, row[1] as string)}`],
    [end.index as number, end[0].length, `return ${end[1]}||${end[2]}||__csD}`],
  ];
  let out = src;
  for (const [at, len, text] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, at) + text + out.slice(at + len);
  return out;
}

export const patches = [slotScreenDim];

export const features: Feature[] = [{ name: "screenDim", patches: ["slotScreenDim"], unique: true, slots: ["screen.dim"] }];
