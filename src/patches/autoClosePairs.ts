// Please see the note about writing patches in ./index

import { showDiff } from './index';

// Auto-closing pairs in Claude Code's text inputs:
//   - typing an opener inserts the pair and leaves the cursor between them,
//     unless the next character is a letter or digit, or (for quotes) the
//     previous one is;
//   - typing a closer that is already right after the cursor steps over it;
//   - backspace between an empty pair deletes both;
//   - with a fullscreen mouse selection inside the input, typing an opener
//     wraps the selected text in the pair.
// Masked (password) input and pasted text are left alone.
//
// Three modules change:
//   - the prompt text input hook, whose key handler ends with
//       if(O.meta)return Fr(O.shortcutKey)??v;if(cs.has(O.name))return;
//       if(U.length===0)return;...return v.insert(U)}
//     (O the key event, v the Cursor, U the typed text);
//   - the search input hook, in its multiline use (the agents view's task
//     and reply boxes; its single-line search boxes are left alone), whose
//     key handler ends with
//       if(d.key.length>=1&&!As.has(d.name)){d.preventDefault();
//       let _=V.insert(d.key);N(_.text),b(_.offset)}
//     (V the Cursor, N sets the text, b sets the cursor offset);
//   - the Ink instance. The selection lives there in screen rows and columns,
//     so the instance is published on globalThis, and the last cleared
//     selection is kept for a moment, because the selection handler may clear
//     it before the input sees the key. The input maps the selection to text
//     offsets through the caret's screen cell and checks that the mapped text
//     equals the selected text.

const MARKER = '/*tweakcc:autoClosePairs*/';
const SEARCH_MARKER = '/*tweakcc:autoClosePairsSearch*/';
const INK_MARKER = '/*tweakcc:autoClosePairsInk*/';
// How long a cleared selection still counts for a typed opener.
const STASH_MS = 150;
const PAIRS: Record<string, string> = {
  '"': '"',
  "'": "'",
  '`': '`',
  '(': ')',
  '[': ']',
  '{': '}',
};
const QUOTES = `"'\``;
const CLOSERS = [...new Set(Object.values(PAIRS))].join('');
const PAIRS_JS = JSON.stringify(PAIRS);

const ID = '[$\\w]+';
const esc = (id: string) => id.replace(/\$/g, '\\$');

type Edit = { at: number; end: number; code: string };

const applyEdits = (oldFile: string, edits: Edit[]): string => {
  let newFile = oldFile;
  // Apply the later edit first so the earlier indexes stay valid.
  for (const { at, end, code } of [...edits].sort((a, b) => b.at - a.at)) {
    const before = newFile;
    newFile = newFile.slice(0, at) + code + newFile.slice(end);
    showDiff(before, newFile, code, at, end);
  }
  return newFile;
};

const uniqueIndex = (file: string, anchor: string): number => {
  const i = file.indexOf(anchor);
  return i !== -1 && file.indexOf(anchor, i + 1) === -1 ? i : -1;
};

// An expression giving the Cursor after typing the one character `input`,
// or undefined to leave the key to the input. `minOffset` is the first
// offset a selection may start at (after a prompt prefix).
const typedExpr = (
  cur: string,
  input: string,
  minOffset: string,
  cursorClass: string,
  columns: string
): string =>
  `(()=>{let acp$t=${cur}.text,acp$o=${cur}.offset,acp$n=acp$t[acp$o]??"",acp$p=acp$t[acp$o-1]??"",acp$w=/[\\p{L}\\p{N}_]/u,acp$c=${PAIRS_JS}[${input}];` +
  `if(acp$c){let acp$i=globalThis.__tweakccInk,acp$l=globalThis.__tweakccLastSel,acp$s=null;globalThis.__tweakccLastSel=null;` +
  `if(acp$i){let acp$q=acp$i.selection;` +
  `if(acp$q&&acp$q.anchor&&acp$q.focus)acp$s={a:acp$q.anchor,f:acp$q.focus,x:acp$i.getSelectedText(),live:1};` +
  `else if(acp$l&&Date.now()-acp$l.t<${STASH_MS})acp$s=acp$l}` +
  `let acp$r=acp$s&&acp$i.caretCell();` +
  `if(acp$r){let acp$a=acp$s.a,acp$b=acp$s.f;` +
  `if(acp$b.row<acp$a.row||acp$b.row===acp$a.row&&acp$b.col<acp$a.col)[acp$a,acp$b]=[acp$b,acp$a];` +
  `let acp$P=${cur}.getPosition(),acp$m=${cur}.measuredText,` +
  `acp$f=(r,c)=>{let L=acp$P.line+r-acp$r.y,C=acp$P.column+c-acp$r.x;` +
  `return L>=0&&L<acp$m.lineCount&&C>=0&&C<=acp$m.getLineLength(L)?acp$m.getOffsetFromPosition({line:L,column:C}):-1},` +
  `acp$x=acp$f(acp$a.row,acp$a.col),acp$y=acp$f(acp$b.row,acp$b.col),` +
  `acp$z=(s)=>s.replace(/\\s+/g," ").trim();` +
  `if(acp$x>=${minOffset}&&acp$y>=acp$x&&acp$y<acp$t.length){` +
  `let acp$e=acp$m.nextOffset(acp$y),acp$v=acp$t.slice(acp$x,acp$e);` +
  `if(acp$z(acp$v)!==""&&acp$z(acp$v)===acp$z(acp$s.x)){` +
  `if(acp$s.live)acp$i.clearTextSelection(),globalThis.__tweakccLastSel=null;` +
  `return ${cursorClass}.fromText(acp$t.slice(0,acp$x)+${input}+acp$v+acp$c+acp$t.slice(acp$e),${columns},acp$e+2)}}}}` +
  `if(${JSON.stringify(CLOSERS)}.includes(${input})&&acp$n===${input})return ${cur}.right();` +
  `if(acp$c&&!acp$w.test(acp$n)&&!(${JSON.stringify(QUOTES)}.includes(${input})&&acp$w.test(acp$p)))return ${cur}.insert(${input}+acp$c).left()})()`;

// An expression that is true when the cursor sits between an empty pair.
const inEmptyPair = (cur: string): string =>
  `${PAIRS_JS}[${cur}.text[${cur}.offset-1]]===${cur}.text[${cur}.offset]&&${cur}.offset<${cur}.text.length`;

// Prompt text input hook.
const writePrompt = (oldFile: string): string | null => {
  const insertMatch = oldFile.match(
    new RegExp(
      `if\\((${ID})\\.meta\\)return ${ID}\\(\\1\\.shortcutKey\\)\\?\\?(${ID});` +
        `if\\(${ID}\\.has\\(\\1\\.name\\)\\)return;if\\((${ID})\\.length===0\\)return;`
    )
  );
  if (!insertMatch || insertMatch.index === undefined) {
    console.error('patch: autoClosePairs: failed to find the prompt insert');
    return null;
  }
  const [, ev, cur, input] = insertMatch;

  const maskMatch = oldFile.match(
    new RegExp(`\\.dispatch\\((${ID})===""\\?\\{type:"kill"`)
  );
  if (!maskMatch) {
    console.error('patch: autoClosePairs: failed to find the input mask');
    return null;
  }
  const mask = maskMatch[1];

  const prefixMatch = oldFile.match(
    new RegExp(
      `function ${ID}\\(\\)\\{if\\((${ID})!==""&&${esc(cur)}\\.offset===\\1\\.length\\)` +
        `return (${ID})\\.fromText\\(${esc(cur)}\\.text\\.slice\\(\\1\\.length\\),(${ID})\\)`
    )
  );
  if (!prefixMatch) {
    console.error('patch: autoClosePairs: failed to find the prompt prefix');
    return null;
  }
  const [, prefix, cursorClass, columns] = prefixMatch;

  const backspaceAnchor = `case"backspace":if(${ev}.superKey)`;
  const backspaceIndex = uniqueIndex(oldFile, backspaceAnchor);
  if (backspaceIndex === -1) {
    console.error('patch: autoClosePairs: failed to find a unique backspace case');
    return null;
  }

  const insertCode =
    `${MARKER}if(${input}.length===1&&${mask}===""){let acp$R=` +
    typedExpr(cur, input, `${prefix}.length`, cursorClass, columns) +
    `;if(acp$R)return acp$R}`;
  const backspaceCode =
    `if(!${ev}.superKey&&!${ev}.meta&&!${ev}.ctrl&&${mask}===""&&${cur}.offset>${prefix}.length&&${inEmptyPair(cur)})` +
    `return ${cur}.backspace().del();`;

  const insertAt = insertMatch.index + insertMatch[0].length;
  const backspaceAt = backspaceIndex + 'case"backspace":'.length;
  return applyEdits(oldFile, [
    { at: insertAt, end: insertAt, code: insertCode },
    { at: backspaceAt, end: backspaceAt, code: backspaceCode },
  ]);
};

const searchInsertPattern = new RegExp(
  `if\\((${ID})\\.key\\.length>=1&&!(${ID})\\.has\\(\\1\\.name\\)\\)\\{\\1\\.preventDefault\\(\\);` +
    `let (${ID})=(${ID})\\.insert\\(\\1\\.key\\);(${ID})\\(\\3\\.text\\),(${ID})\\(\\3\\.offset\\)\\}`
);

// Search input hook, multiline only (the agents view's boxes).
const writeSearch = (oldFile: string): string | null => {
  const insertMatch = oldFile.match(searchInsertPattern);
  if (!insertMatch || insertMatch.index === undefined) return null;
  const [, ev, keySet, , cur, setText, setOffset] = insertMatch;

  // The handler's Cursor: the last `V=X.fromText(text,columns,offset)` before
  // the insert.
  const fromTextRe = new RegExp(
    `[,; ]${esc(cur)}=(${ID})\\.fromText\\(${ID},(${ID}),${ID}\\)`,
    'g'
  );
  let fromTextMatch: RegExpExecArray | null = null;
  for (const m of oldFile.slice(0, insertMatch.index).matchAll(fromTextRe)) {
    fromTextMatch = m;
  }
  const backspaceAnchor = `if(${ev}.name==="backspace"){`;
  const backspaceIndex = uniqueIndex(oldFile, backspaceAnchor);
  if (!fromTextMatch || backspaceIndex === -1) {
    console.error('patch: autoClosePairs: failed to find the search input cursor or backspace');
    return null;
  }
  const [, cursorClass, columns] = fromTextMatch;

  // Pair only in multiline inputs (the agents view boxes), not in the
  // single-line search and filter boxes that share the hook.
  const multilineMatch = oldFile.match(
    new RegExp(`backspaceExitsOnEmpty:${ID}=!0,multiline:(${ID})=!1`)
  );
  if (!multilineMatch) {
    console.error('patch: autoClosePairs: failed to find the search input multiline option');
    return null;
  }
  const multiline = multilineMatch[1];

  const insertCode =
    `${SEARCH_MARKER}if(${multiline}&&${ev}.key.length===1&&!${keySet}.has(${ev}.name)){let acp$R=` +
    typedExpr(cur, `${ev}.key`, '0', cursorClass, columns) +
    `;if(acp$R){${ev}.preventDefault();${setText}(acp$R.text),${setOffset}(acp$R.offset);return}}`;
  const backspaceCode =
    `if(${multiline}&&!${ev}.superKey&&!${ev}.meta&&!${ev}.ctrl&&${cur}.offset>0&&${inEmptyPair(cur)}){` +
    `${ev}.preventDefault();let acp$B=${cur}.backspace().del();${setText}(acp$B.text),${setOffset}(acp$B.offset);return}`;

  const insertAt = insertMatch.index;
  const backspaceAt = backspaceIndex + backspaceAnchor.length;
  return applyEdits(oldFile, [
    { at: insertAt, end: insertAt, code: insertCode },
    { at: backspaceAt, end: backspaceAt, code: backspaceCode },
  ]);
};

// Ink module: publish the instance and keep the last cleared selection.
const writeInk = (oldFile: string): string | null => {
  const clearAnchor = 'clearTextSelection(){this.overlays.clearTextSelection()}';
  const declMatch = oldFile.match(
    new RegExp(`setCursorDeclaration=\\(${ID},${ID}\\)=>\\{`)
  );
  const clearIndex = uniqueIndex(oldFile, clearAnchor);
  if (
    !declMatch ||
    declMatch.index === undefined ||
    clearIndex === -1 ||
    !oldFile.includes('caretCell(){') ||
    !oldFile.includes('get selection(){return this.overlays.selection}')
  ) {
    return null;
  }
  const declAt = declMatch.index + declMatch[0].length;
  return applyEdits(oldFile, [
    { at: declAt, end: declAt, code: `${INK_MARKER}globalThis.__tweakccInk=this;` },
    {
      at: clearIndex,
      end: clearIndex + clearAnchor.length,
      code:
        'clearTextSelection(){let acp$q=this.overlays.selection;' +
        'if(acp$q&&acp$q.anchor&&acp$q.focus)globalThis.__tweakccLastSel=' +
        '{a:{...acp$q.anchor},f:{...acp$q.focus},x:this.getSelectedText(),t:Date.now()};' +
        'this.overlays.clearTextSelection()}',
    },
  ]);
};

export const writeAutoClosePairs = (oldFile: string): string | null => {
  if ([MARKER, SEARCH_MARKER, INK_MARKER].some(m => oldFile.includes(m))) {
    return oldFile;
  }
  if (oldFile.includes('setCursorDeclaration=')) return writeInk(oldFile);
  if (searchInsertPattern.test(oldFile)) return writeSearch(oldFile);
  return writePrompt(oldFile);
};
