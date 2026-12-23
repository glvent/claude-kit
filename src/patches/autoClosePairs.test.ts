import { afterEach, describe, expect, it, vi } from 'vitest';

import { writeAutoClosePairs } from './autoClosePairs';

// Trimmed from CC 2.1.337 chunk-vsrs4wsk.js (prompt text input hook).
const EXCERPT =
  'function Sn(){if(z!==""&&v.offset===z.length)return nd.fromText(v.text.slice(z.length),J);return v.backspace()}' +
  'function it(O,U){let Q=O.startsWith(z)?O.slice(z.length):O;return ue.dispatch(H===""?{type:"kill",text:Q,direction:U}:{type:"interrupt"}),us(Q,H),Q}' +
  'function Kr(O,U){switch(O.name){case"escape":return v;' +
  'case"backspace":if(O.superKey)return On();if(O.meta||O.ctrl)return Nr();return Sn();' +
  'case"tab":return}if(O.ctrl)return Dr(O.shortcutKey);if(O.meta)return Fr(O.shortcutKey)??v;' +
  'if(cs.has(O.name))return;if(U.length===0)return;return v.insert(U)}';

// A minimal Cursor with the methods the injected code calls.
class Cursor {
  constructor(
    public text: string,
    public offset: number
  ) {}
  static fromText(text: string, _columns?: number, offset = 0) {
    return new Cursor(text, offset);
  }
  // One unwrapped line: columns are offsets.
  get measuredText() {
    const text = this.text;
    return {
      lineCount: 1,
      getLineLength: () => text.length,
      getOffsetFromPosition: (p: { column: number }) => p.column,
      nextOffset: (o: number) => Math.min(text.length, o + 1),
    };
  }
  getPosition() {
    return { line: 0, column: this.offset };
  }
  insert(s: string) {
    const t = this.text;
    return new Cursor(t.slice(0, this.offset) + s + t.slice(this.offset), this.offset + s.length);
  }
  left() {
    return new Cursor(this.text, Math.max(0, this.offset - 1));
  }
  right() {
    return new Cursor(this.text, Math.min(this.text.length, this.offset + 1));
  }
  backspace() {
    if (this.offset === 0) return this;
    const t = this.text;
    return new Cursor(t.slice(0, this.offset - 1) + t.slice(this.offset), this.offset - 1);
  }
  del() {
    const t = this.text;
    return new Cursor(t.slice(0, this.offset) + t.slice(this.offset + 1), this.offset);
  }
}

type Key = { name: string; superKey?: boolean; meta?: boolean; ctrl?: boolean };

// Builds the patched key handler over a cursor at `|` in `state`.
const handler = (patched: string, state: string, mask = '', prefix = '') => {
  const offset = state.indexOf('|');
  const v = new Cursor(state.replace('|', ''), offset);
  const run = new Function(
    'v', 'z', 'H', 'nd', 'cs', 'ue', 'us', 'J', 'On', 'Nr', 'Dr', 'Fr',
    `${patched};return Kr;`
  );
  const Kr = run(v, prefix, mask, Cursor, new Set(['return']), {}, () => {}, 0,
    () => v, () => v, () => v, () => v) as (k: Key, input: string) => Cursor | undefined;
  return (k: Key, input = '') => {
    const c = Kr(k, input);
    return c && c.text.slice(0, c.offset) + '|' + c.text.slice(c.offset);
  };
};

describe('writeAutoClosePairs', () => {
  const patched = writeAutoClosePairs(EXCERPT)!;
  const type = (state: string, ch: string, mask = '') =>
    handler(patched, state, mask)({ name: ch }, ch);
  const backspace = (state: string, key: Partial<Key> = {}, prefix = '') =>
    handler(patched, state, '', prefix)({ name: 'backspace', ...key });

  it('patches and is idempotent', () => {
    expect(patched).not.toBe(EXCERPT);
    expect(writeAutoClosePairs(patched)).toBe(patched);
  });

  it('inserts the pair with the cursor between', () => {
    expect(type('|', '(')).toBe('(|)');
    expect(type('a |', '"')).toBe('a "|"');
    expect(type('|', '`')).toBe('`|`');
    expect(type('x |', '[')).toBe('x [|]');
    expect(type('|)', '{')).toBe('{|})');
  });

  it('steps over a closer that follows the cursor', () => {
    expect(type('(|)', ')')).toBe('()|');
    expect(type('"a|"', '"')).toBe('"a"|');
    expect(type('|', ')')).toBe(')|');
  });

  it('does not pair before a word character or a quote after one', () => {
    expect(type('|foo', '(')).toBe('(|foo');
    expect(type('don|', "'")).toBe("don'|");
    expect(type('"foo|', '"')).toBe('"foo"|');
  });

  it('leaves masked input and pasted text alone', () => {
    expect(type('|', '(', '*')).toBe('(|');
    expect(handler(patched, '|')({ name: '' }, '("')).toBe('("|');
  });

  it('deletes an empty pair on backspace', () => {
    expect(backspace('(|)')).toBe('|');
    expect(backspace('a"|"b')).toBe('a|b');
    expect(backspace('(|x)')).toBe('|x)');
    expect(backspace('(|)', { ctrl: true })).toBe('(|)');
  });

  it('keeps the prompt prefix intact', () => {
    expect(backspace('(|)', {}, '(')).toBe('|)');
  });

  describe('wraps a mouse selection', () => {
    type Cell = { row: number; col: number };
    // The prompt is drawn at screen row 5 from column 2; `sel` is
    // [startOffset, endOffsetInclusive] in the text.
    const ink = (state: string, sel: [number, number] | null) => {
      const text = state.replace('|', '');
      const at = (o: number): Cell => ({ row: 5, col: 2 + o });
      const inst = {
        selection: sel ? { anchor: at(sel[1]), focus: at(sel[0]) } : { anchor: null, focus: null },
        getSelectedText: () => (sel ? text.slice(sel[0], sel[1] + 1) : ''),
        caretCell: () => ({ x: 2 + state.indexOf('|'), y: 5 }),
        clearTextSelection: vi.fn(),
      };
      (globalThis as Record<string, unknown>).__tweakccInk = inst;
      return inst;
    };
    afterEach(() => {
      delete (globalThis as Record<string, unknown>).__tweakccInk;
      delete (globalThis as Record<string, unknown>).__tweakccLastSel;
    });

    it('wraps the selected word and clears the selection', () => {
      const inst = ink('say hello|', [4, 8]);
      expect(type('say hello|', '"')).toBe('say "hello"|');
      expect(inst.clearTextSelection).toHaveBeenCalled();
      ink('a b|', [0, 0]);
      expect(type('a b|', '(')).toBe('(a)| b');
    });

    it('uses a selection cleared just before the key', () => {
      ink('x foo y|', null);
      (globalThis as Record<string, unknown>).__tweakccLastSel = {
        a: { row: 5, col: 4 }, f: { row: 5, col: 6 }, x: 'foo', t: Date.now(),
      };
      expect(type('x foo y|', "'")).toBe("x 'foo'| y");
      (globalThis as Record<string, unknown>).__tweakccLastSel = {
        a: { row: 5, col: 4 }, f: { row: 5, col: 6 }, x: 'foo', t: Date.now() - 5000,
      };
      expect(type('x foo y|', '[')).toBe('x foo y[|]');
    });

    it('ignores a selection outside the prompt', () => {
      const inst = ink('ab|', [0, 1]);
      inst.getSelectedText = () => 'zz';
      expect(type('ab|', '"')).toBe('ab"|');
      inst.selection = { anchor: { row: 1, col: 2 }, focus: { row: 1, col: 3 } } as never;
      expect(type('ab |', '(')).toBe('ab (|)');
    });
  });

  it('publishes the Ink instance and stashes a cleared selection', () => {
    const INK =
      'class Ink{setCursorDeclaration=(h,b)=>{this.d=h};caretCell(){return null}' +
      'get selection(){return this.overlays.selection}getSelectedText(){return this.overlays.getSelectedText()}' +
      'clearTextSelection(){this.overlays.clearTextSelection()}}';
    const out = writeAutoClosePairs(INK)!;
    expect(out).not.toBe(INK);
    expect(writeAutoClosePairs(out)).toBe(out);
    const Ink = new Function(`${out};return Ink;`)();
    const sel = { anchor: { row: 1, col: 2 }, focus: { row: 1, col: 4 } };
    const i = new Ink();
    i.overlays = {
      selection: sel,
      getSelectedText: () => 'foo',
      clearTextSelection: () => Object.assign(sel, { anchor: null, focus: null }),
    };
    i.setCursorDeclaration(null);
    const g = globalThis as Record<string, unknown>;
    expect(g.__tweakccInk).toBe(i);
    i.clearTextSelection();
    expect(g.__tweakccLastSel).toMatchObject({ a: { row: 1, col: 2 }, f: { row: 1, col: 4 }, x: 'foo' });
    delete g.__tweakccInk;
    delete g.__tweakccLastSel;
  });

  describe('search input', () => {
    // Trimmed from CC 2.1.337 chunk-4p1kfz89.js (RH, the search input hook).
    const SEARCH =
      'function RH({backspaceExitsOnEmpty:U=!0,multiline:E=!1}){' +
      'function Ee(d){let W=J.current,ce=we.current,V=nd.fromText(W,Me,ce);' +
      'if(d.name==="backspace"){if(d.preventDefault(),d.meta||d.ctrl){N("");return}' +
      'let _=V.backspace();N(_.text),b(_.offset);return}' +
      'if(d.key.length>=1&&!As.has(d.name)){d.preventDefault();let _=V.insert(d.key);N(_.text),b(_.offset)}}return Ee}';
    const out = writeAutoClosePairs(SEARCH)!;
    const press = (
      state: string,
      key: Partial<Key> & { key?: string },
      multiline = true
    ) => {
      const offset = state.indexOf('|');
      const st = { text: state.replace('|', ''), offset };
      const Ee = new Function(
        'J', 'we', 'nd', 'Me', 'N', 'b', 'As',
        `${out};return RH({multiline:${multiline}});`
      )(
        { current: st.text }, { current: offset }, Cursor, 80,
        (t: string) => (st.text = t), (o: number) => (st.offset = o), new Set(['tab'])
      );
      Ee({ name: key.key ?? '', key: key.key ?? '', preventDefault: () => {}, ...key });
      return st.text.slice(0, st.offset) + '|' + st.text.slice(st.offset);
    };

    it('patches and is idempotent', () => {
      expect(out).not.toBe(SEARCH);
      expect(writeAutoClosePairs(out)).toBe(out);
    });

    it('pairs, steps over and deletes pairs', () => {
      expect(press('a |', { key: '(' })).toBe('a (|)');
      expect(press('(|)', { key: ')' })).toBe('()|');
      expect(press('don|', { key: "'" })).toBe("don'|");
      expect(press('"|"', { name: 'backspace' })).toBe('|');
      expect(press('ab|', { name: 'backspace' })).toBe('a|');
    });

    it('leaves single-line search boxes alone', () => {
      expect(press('a |', { key: '(' }, false)).toBe('a (|');
      expect(press('(|)', { name: 'backspace' }, false)).toBe('|)');
    });

    it('wraps a mouse selection', () => {
      const g = globalThis as Record<string, unknown>;
      g.__tweakccInk = {
        selection: { anchor: { row: 3, col: 6 }, focus: { row: 3, col: 8 } },
        getSelectedText: () => 'foo',
        caretCell: () => ({ x: 9, y: 3 }),
        clearTextSelection: () => {},
      };
      expect(press('ab foo|', { key: '"' })).toBe('ab "foo"|');
      delete g.__tweakccInk;
    });
  });

  it('returns null when the anchor is absent', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(writeAutoClosePairs('function Kr(O,U){}')).toBeNull();
    spy.mockRestore();
  });
});
