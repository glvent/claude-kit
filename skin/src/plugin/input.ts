// Pure helpers shared between the sandboxed Claude Code hook and its tests.
export type Edit = {
  text: string;
  cursor: number;
  start: number;
  end: number;
  inputText: string;
  key?: { key: string; ctrl?: boolean; meta?: boolean };
};
const pairs: Record<string, string> = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'", "`": "`" };
const word = /[\p{L}\p{N}_]/u;

export function pairEdit(edit: Edit): { inputText: string; end: number; advance: number } | undefined {
  const { key, text, cursor, start, end, inputText } = edit;
  // Paste, completion, bursts, cursor moves and modified shortcuts pass through.
  if (!key || key.ctrl || key.meta) return;
  const previous = text[cursor - 1] ?? "";
  const next = text[cursor] ?? "";
  if (
    inputText === "" &&
    key.key.toLowerCase() === "backspace" &&
    start === cursor - 1 &&
    end === cursor &&
    next &&
    pairs[previous] === next
  )
    return { inputText: "", end: end + 1, advance: 0 };
  if (inputText.length !== 1 || start !== cursor || end !== cursor) return;
  if (inputText === next && Object.values(pairs).includes(next)) return { inputText, end: end + 1, advance: 0 };
  const closer = pairs[inputText];
  if (!closer || word.test(next) || (closer === inputText && word.test(previous))) return;
  return { inputText: inputText + closer, end, advance: -1 };
}

export type Highlight = {
  regex: string;
  regexFlags?: string;
  foregroundColor?: string | null;
  backgroundColor?: string | null;
  styling?: string[];
  enabled?: boolean;
};

export function compileRules(rules: Highlight[]) {
  return rules.flatMap((rule) => {
    if (rule.enabled === false) return [];
    const flags = rule.regexFlags ?? "";
    const pattern = new RegExp(rule.regex, flags.includes("g") ? flags : flags + "g");
    const styles = rule.styling ?? [];
    return [
      {
        pattern,
        style: {
          ...(rule.foregroundColor && { color: rule.foregroundColor }),
          ...(rule.backgroundColor && { backgroundColor: rule.backgroundColor }),
          ...Object.fromEntries(
            ["bold", "italic", "underline", "strikethrough", "dimColor"]
              .filter((k) => styles.includes(k))
              .map((k) => [k, true]),
          ),
        },
      },
    ];
  });
}

export function highlights(text: string, rules: ReturnType<typeof compileRules>) {
  return rules.flatMap(({ pattern, style }) =>
    Array.from(text.matchAll(pattern), (match) => ({
      start: match.index,
      end: match.index + match[0].length,
      ...style,
    })).filter((span) => span.end > span.start),
  );
}
