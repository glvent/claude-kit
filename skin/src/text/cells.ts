// How many terminal cells text takes, and text cut by cells. No drawing here.

// Drawn two cells wide: CJK, Hangul, fullwidth forms, emoji.
const WIDE =
  /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦\u{20000}-\u{3FFFD}]|\p{Emoji_Presentation}/u;

// Drawn on the character before: combining marks, joiners, variation selectors.
const ZERO = /\p{M}|[​-‍︀-️]/u;

const cellsOf = (char: string): number => (ZERO.test(char) ? 0 : WIDE.test(char) ? 2 : 1);

export const widthOf = (text: string): number => {
  let n = 0;
  for (const char of text) n += cellsOf(char);
  return n;
};

// The longest start of `text` that fits `width` cells.
export const take = (text: string, width: number): string => {
  let n = 0;
  let out = "";
  for (const char of text) {
    n += cellsOf(char);
    if (n > width) break;
    out += char;
  }
  return out;
};

// `text` cut into rows of at most `width` cells; a character wider than
// `width` takes a row of its own. One empty row for empty text.
export const chunk = (text: string, width: number): string[] => {
  const rows: string[] = [];
  let rest = text;
  while (rest !== "") {
    const row = take(rest, width) || ([...rest][0] ?? rest);
    rows.push(row);
    rest = rest.slice(row.length);
  }
  return rows.length > 0 ? rows : [""];
};

// How many rows `text` takes when wrapped at word breaks to `width` cells, as
// the prompt input wraps it; a word wider than `width` breaks by cells. Each
// line of `text` takes at least one row.
export const wrappedRows = (text: string, width: number): number => {
  const w = Math.max(1, width);
  let rows = 0;
  for (const line of text.split("\n")) {
    let used = 0;
    let n = 1;
    for (const word of line.split(/(?<= )/)) {
      const cells = widthOf(word);
      const bare = widthOf(word.trimEnd());
      if (used > 0 && used + bare > w) {
        n += 1;
        used = 0;
      }
      if (bare > w) {
        const parts = chunk(word, w);
        n += parts.length - 1;
        used = widthOf(parts[parts.length - 1] as string);
      } else used += cells;
    }
    rows += n;
  }
  return rows;
};
