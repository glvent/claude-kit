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
