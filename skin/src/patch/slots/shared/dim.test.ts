import { describe, expect, it } from "vitest";
import { features, patches, slotScreenDim } from "./dim.ts";

// The search highlighter and the overlay class in Claude Code 2.1.337.
const excerpt = "function LS(h,b,v){if(!b)return!1;let k=Ec(h,b);for(let{row:P,col:H,len:U}of k)Hu(h,P,H,H+U,(W)=>v.withInverse(W));return k.length>0}function HS(h){try{h()}catch(b){Ne(b)?t(`selection take-down aborted: ${d(b)}`):i(b)}}function FS(){let h=We();return{subscribe:(b)=>h.subscribe(()=>HS(b)),announce:h.emit}}class qm{rootNode;stylePool;host;selection=px();searchHighlightQuery=\"\";searchPositions=null;selectionListeners=new Set;selectionTakeDown=FS();hoveredLink;hoveredLinkSpans=[];litMark;prevOverlaySig=\"\";constructor(h,b,v){this.rootNode=h;this.stylePool=b;this.host=v;lr(this)}changedSinceLastFrame(){let{anchor:h,focus:b}=this.selection,v=this.searchPositions,k=`${h?.row},${h?.col},${b?.row},${b?.col}|${this.searchHighlightQuery}|${v?.currentIdx},${v?.rowOffset},${v?.positions.length}|${this.litMark}`,P=k!==this.prevOverlaySig||this.hoveredLinkSpans.length>0;return this.prevOverlaySig=k,P}isActive(){let{anchor:h,focus:b}=this.selection,v=this.searchPositions;return h!==null&&b!==null&&!odt(this.selection)||!!this.searchHighlightQuery||!!v}followScroll(h){if(h&&this.selection.anchor&&this.selection.anchor.row>=h.viewportTop&&this.selection.anchor.row<=h.viewportBottom&&(this.selection.virtualAnchorCol??this.selection.anchor.col)>=h.viewportLeft&&(this.selection.virtualAnchorCol??this.selection.anchor.col)<=h.viewportRight){let{delta:b,viewportTop:v,viewportBottom:k}=h,P=b>0?v:k+b+1,H=b>0?v+b-1:k,U=b>0?\"above\":\"below\";if(this.selection.isDragging){if($n(this.selection))zh(this.selection,this.host.screen(),P,H,U);Rx(this.selection,-b,v,k)}else if(!this.selection.focus||this.selection.focus.row>=v&&this.selection.focus.row<=k&&(this.selection.virtualFocusCol??this.selection.focus.col)>=h.viewportLeft&&(this.selection.virtualFocusCol??this.selection.focus.col)<=h.viewportRight){if($n(this.selection))zh(this.selection,this.host.screen(),P,H,U);Cx(this.selection,-b,v,k,this.host.screen().width)}}}paint(h,b,v){if(this.hoveredLink!==void 0||this.hoveredLinkSpans.length>0){if(this.hoveredLinkSpans=av(h,b,v,this.hoveredLink,this.stylePool),this.hoveredLinkSpans.length===0)this.hoveredLink=void 0}if(this.litMark!==void 0){let H=$u(h).get(this.litMark)??[];em(h,H,this.stylePool)}let k=$n(this.selection)&&!odt(this.selection);if(k)Mx(h,this.selection,this.stylePool);let P=LS(h,this.searchHighlightQuery,this.stylePool);if(this.searchPositions){let H=this.searchPositions,U=wS(h,this.stylePool,H.positions,H.rowOffset,H.currentIdx);P=P||U}return k||P}hoverLinkAt(h,b,v){let k=v?Ai(this.host.screen(),h,b):void 0,P=this.hoveredLinkSpans.some((H)=>H.row===b&&h>=H.from&&h<=H.to);if(k!==this.hoveredLink||k!==void 0&&!P)this.hoveredLink=k,this.host.scheduleRender()}lightMark(h){this.litMark=h,this.host.scheduleRender()}}\nexport{qm};\n";

const DIM = '__claudeSkin.value("screen.dim",!1,{})';

describe("slotScreenDim", () => {
  const out = slotScreenDim(excerpt) as string;

  it("adds the dim state to the overlay's signature and activity", () => {
    expect(out).toContain("|${this.litMark}|${" + DIM + "}`,P=");
    expect(out).toContain(`;return ${DIM}||h!==null&&b!==null`);
  });

  it("dims every row through the search highlighter's row painter, and reports a repaint", () => {
    expect(out).toContain(`paint(h,b,v){let __csD=${DIM};if(__csD)((S,R)=>{`);
    expect(out).toContain("})(h,Hu);if(this.hoveredLink!==void 0");
    expect(out).toContain("return k||P||__csD}hoverLinkAt(");
  });

  it("maps a style to its faint twin once per pool generation", () => {
    const body = out.slice(out.indexOf("paint(h,b,v){"), out.indexOf("hoverLinkAt("));
    const painted: number[][] = [];
    const interned: { code: string }[][] = [];
    const pool = {
      generation: 0,
      get: (i: number) => (i === 0 ? undefined : i === 2 ? [{ code: "\x1b[2m" }] : [{ code: "\x1b[1m" }]),
      intern: (codes: { code: string }[]) => (interned.push(codes), 9),
    };
    const screen = { height: 2, width: 3 };
    const Hu = (_s: unknown, row: number, from: number, to: number, f: (i: number) => number) => painted.push([row, from, to, f(1), f(1), f(2), f(0)]);
    const overlay = { stylePool: pool, hoveredLinkSpans: [], litMark: undefined, selection: {}, searchQuery: "" } as Record<string, unknown>;
    const paint = new Function("Hu", "__claudeSkin", "$n", "LS", `return function ${body.replace("paint(", "(")}`)(
      Hu,
      { value: () => true },
      () => false,
      () => false,
    );
    expect(paint.call(overlay, screen)).toBe(true);
    expect(painted).toEqual([
      [0, 0, 3, 9, 9, 2, 9],
      [1, 0, 3, 9, 9, 2, 9],
    ]);
    expect(interned).toEqual([[{ code: "\x1b[1m" }, { type: "ansi", code: "\x1b[2m", endCode: "\x1b[22m" }], [{ type: "ansi", code: "\x1b[2m", endCode: "\x1b[22m" }]]);
  });

  it("maps a style through a function value, leaves its outputs alone, and resets when the value changes", () => {
    const body = out.slice(out.indexOf("paint(h,b,v){"), out.indexOf("hoverLinkAt("));
    const seen: number[] = [];
    const interned: { code: string }[][] = [];
    const pool = {
      generation: 0,
      get: (i: number) => (i === 1 ? [{ code: "\x1b[1m" }] : undefined),
      intern: (codes: { code: string }[]) => (interned.push(codes), 9),
    };
    const screen = { height: 1, width: 3 };
    const Hu = (_s: unknown, _row: number, _from: number, _to: number, f: (i: number) => number) => seen.push(f(1), f(1), f(9));
    const overlay = { stylePool: pool, hoveredLinkSpans: [], litMark: undefined, selection: {}, searchQuery: "" } as Record<string, unknown>;
    let value: unknown = (codes: { code: string }[]) => [...codes, { code: "x" }];
    const paint = new Function("Hu", "__claudeSkin", "$n", "LS", `return function ${body.replace("paint(", "(")}`)(
      Hu,
      { value: () => value },
      () => false,
      () => false,
    );
    expect(paint.call(overlay, screen)).toBeTruthy();
    expect(seen).toEqual([9, 9, 9]);
    expect(interned).toEqual([[{ code: "\x1b[1m" }, { code: "x" }]]);
    value = (codes: { code: string }[]) => codes;
    paint.call(overlay, screen);
    expect(interned).toHaveLength(2);
  });

  // The overlay's paint as a function, with the row painter and the slot's value given.
  const painter = (row: (screen: Screen, r: number, from: number, to: number) => void, value: unknown) => {
    const body = out.slice(out.indexOf("paint(h,b,v){"), out.indexOf("hoverLinkAt("));
    const pool = { generation: 0, get: () => [], intern: () => 9 };
    const overlay = { stylePool: pool, hoveredLinkSpans: [], litMark: undefined, selection: {}, searchQuery: "" } as Record<string, unknown>;
    const paint = new Function("Hu", "__claudeSkin", "$n", "LS", `return function ${body.replace("paint(", "(")}`)(row, { value: () => value }, () => false, () => false);
    return (screen: Screen) => paint.call(overlay, screen);
  };
  type Screen = { height: number; width: number; noSelect?: Uint8Array; cells?: Int32Array; charPool?: { get(i: number): string | undefined } };

  it("leaves the kept box's cells alone, rounding its layout outward", () => {
    const rows: number[][] = [];
    const node = { cachedLayout: { x: 1, y: 1, width: 1.5, height: 1 } };
    const paint = painter((_s, r, from, to) => rows.push([r, from, to]), Object.assign((c: unknown) => c, { keep: () => node }));
    paint({ height: 3, width: 4 });
    expect(rows).toEqual([
      [0, 0, 4],
      [1, 0, 1],
      [1, 3, 4],
      [2, 0, 4],
    ]);
  });

  it("dims every row while the kept box has no layout or is gone", () => {
    const rows: number[][] = [];
    let node: unknown = {};
    const paint = painter((_s, r, from, to) => rows.push([r, from, to]), Object.assign((c: unknown) => c, { keep: () => node }));
    paint({ height: 2, width: 4 });
    node = null;
    paint({ height: 1, width: 4 });
    expect(rows).toEqual([
      [0, 0, 4],
      [1, 0, 4],
      [0, 0, 4],
    ]);
  });

  it("dims noSelect cells too, and gives the screen its noSelect map back", () => {
    const seen: number[][] = [];
    const noSelect = new Uint8Array([1, 0, 1, 1]);
    const screen: Screen = { height: 2, width: 2, noSelect };
    const paint = painter((s) => seen.push([...(s.noSelect ?? [])]), true);
    paint(screen);
    expect(seen).toEqual([
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ]);
    expect(screen.noSelect).toBe(noSelect);
    expect([...noSelect]).toEqual([1, 0, 1, 1]);
  });

  it("gives the noSelect map back when a row fails", () => {
    const noSelect = new Uint8Array(4);
    const screen: Screen = { height: 2, width: 2, noSelect };
    const paint = painter(() => {
      throw new Error("row");
    }, true);
    expect(() => paint(screen)).toThrow("row");
    expect(screen.noSelect).toBe(noSelect);
  });

  it("leaves an image's placeholder cells alone", () => {
    const rows: number[][] = [];
    const chars = ["a", String.fromCodePoint(0x10eeee, 0x305), " "];
    // Row 0: a, image, image, a; row 1: image, a, a, a.
    const ids = [0, 1, 1, 0, 1, 0, 2, 0];
    const cells = new Int32Array(16);
    ids.forEach((c, i) => (cells[i << 1] = c));
    const paint = painter((_s, r, from, to) => rows.push([r, from, to]), true);
    paint({ height: 2, width: 4, cells, charPool: { get: (i: number) => chars[i] } } as Screen);
    expect(rows).toEqual([
      [0, 0, 1],
      [0, 3, 4],
      [1, 1, 4],
    ]);
  });

  it("lets a function value see the frame before any cell dims", () => {
    const order: string[] = [];
    const value = Object.assign((c: unknown) => c, { snap: (s: Screen, pool: unknown) => order.push(`snap ${s.width} ${typeof pool}`) });
    const paint = painter(() => order.push("row"), value);
    paint({ height: 1, width: 2 });
    expect(order).toEqual(["snap 2 object", "row"]);
  });

  it("dims on when the snap fails", () => {
    const rows: number[] = [];
    const value = Object.assign((c: unknown) => c, {
      snap: () => {
        throw new Error("snap");
      },
    });
    painter((_s, r) => rows.push(r), value)({ height: 1, width: 2 });
    expect(rows).toEqual([0]);
  });

  it("matches identifiers with $", () => {
    const dollar = excerpt.replaceAll("Hu(", "$Hu(").replace("paint(h,b,v)", "paint($h,b,v)");
    expect(slotScreenDim(dollar)).toContain("})($h,$Hu);if(this.hoveredLink");
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotScreenDim("let a=1;\nexport{a};\n")).toBeNull();
    expect(slotScreenDim(out)).toBe(out);
  });

  it("registers the slot", () => {
    expect(patches).toEqual([slotScreenDim]);
    expect(features[0]?.slots).toEqual(["screen.dim"]);
    expect(features[0]?.unique).toBe(true);
  });
});
