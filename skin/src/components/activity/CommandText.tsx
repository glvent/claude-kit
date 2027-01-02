import { Text } from "@host";
import type { FillProps } from "../../features/feature.ts";
import { color } from "../../tokens/color.ts";

/**
 * The command's name, `/resume` in `/resume foo`, or undefined when the row is
 * not a command: a path such as `/Users/me/a.txt` is not one.
 */
export const commandName = (text: string): string | undefined => {
  const name = text.split(" ")[0] ?? "";
  return text.startsWith("/") && !/[/.]/.test(name.slice(1)) ? name : undefined;
};

/** A sent slash command row's text: the name in gold and bold, the arguments in the stock text color. */
export function CommandText({ text, stock }: { text: string } & FillProps) {
  const name = commandName(text);
  if (name === undefined) return stock();
  return (
    <Text color={color.sentPromptText}>
      <Text color={color.commandName} bold>
        {name}
      </Text>
      {text.slice(name.length)}
    </Text>
  );
}
