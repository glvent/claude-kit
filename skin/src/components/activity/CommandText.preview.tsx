// What `claude-skin preview CommandText` draws: a sent slash command row.
import { Text } from "@host";
import { color } from "../../tokens/color.ts";
import { CommandText } from "./CommandText.tsx";

const text = "/model opus";

export default () => <CommandText text={text} stock={() => <Text color={color.sentPromptText}>{text}</Text>} />;
