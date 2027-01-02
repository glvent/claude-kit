import { useState, type ReactNode } from "react";
import { Box, Text } from "@host";
import type { FillProps } from "../../features/feature.ts";
import { color } from "../../tokens/color.ts";
import { space } from "../../tokens/space.ts";

/** How a choice draws. The `planApproval` feature gives each option one. */
export type PlanRow = {
  icon: string;
  label: string;
  /** Skips every permission check, so its icon warns once chosen. */
  danger?: boolean;
  /** Takes typed feedback: the row draws the field in place of the label. */
  input?: boolean;
  /** Shown under the field once it has text. */
  hint?: string;
  /** Columns from the fill's left edge to the label. */
  indent: number;
};

/** The top of the frame: the plan under a border that carries the title. The choices close the frame. */
export function PlanBody({ marginTop, stock }: FillProps & { marginTop: number }) {
  return (
    <Box flexDirection="column" flexShrink={0} marginTop={marginTop}>
      <Box flexDirection="column" borderStyle="round" borderBottom={false} borderColor={color.planFrame} paddingX={space.planPadX}>
        {stock()}
      </Box>
      {/* A box draws its border over its children, so the title comes after the box. */}
      <Box position="absolute" top={0} left={2}>
        <Text color={color.planTitle}>{" Plan "}</Text>
      </Box>
    </Box>
  );
}

type ChoiceProps = FillProps & {
  row: PlanRow;
  rowValue?: string;
  isFocused: boolean;
  onClick?: () => void;
  /** The engine's own row, which for an input option is its field. */
  children?: ReactNode;
};

/** One way to answer the plan. The chosen one sits on a fill as wide as the frame. */
export function PlanChoice({ row, rowValue, isFocused, onClick, children }: ChoiceProps) {
  const [hovered, setHovered] = useState(false);
  const lit = isFocused || hovered;
  const icon = !isFocused ? color.planChoice : row.danger ? color.planChoiceDanger : color.planChoiceIcon;
  return (
    <Box flexDirection="column" flexShrink={0} onClick={onClick} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <Box flexDirection="row" paddingX={space.planChoicePadX} backgroundColor={isFocused ? color.planChoiceFill : undefined}>
        <Box width={space.planChoiceIcon} flexShrink={0}>
          <Text color={icon}>{row.icon}</Text>
        </Box>
        {row.input ? (
          children
        ) : (
          <Text color={lit ? color.planChoiceText : color.planChoice} bold={isFocused} wrap="truncate-end">
            {row.label}
          </Text>
        )}
      </Box>
      {row.hint && isFocused && rowValue && (
        <Box paddingLeft={row.indent}>
          <Text color={color.planHint}>{row.hint}</Text>
        </Box>
      )}
    </Box>
  );
}
