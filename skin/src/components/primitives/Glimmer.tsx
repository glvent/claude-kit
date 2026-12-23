import { useEffect, useState } from "react";
import { Text } from "@host";
import { motion } from "../../tokens/motion.ts";

type GlimmerOptions = { base: string; shimmer: string; frame: number; gap: number };

/** One Text per character. A plain function, so it adds no element of its own. */
export const glimmer = (text: string, { base, shimmer, frame, gap }: GlimmerOptions) => {
  const chars = [...text];
  const pos = (frame % (chars.length + gap)) - motion.glimmerLead;
  return chars.map((ch, i) => {
    const dist = Math.abs(i - pos);
    // The lit column takes no color, so it draws in the terminal's own.
    if (dist < motion.glimmerCore) return <Text key={i} bold>{ch}</Text>;
    return <Text key={i} bold color={dist < motion.glimmerBand ? shimmer : base}>{ch}</Text>;
  });
};

/** Counts frames while active, from 0 each time it turns on. */
export const useGlimmerFrame = (active: boolean, stepMs: number): number => {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!active) return;
    setFrame(0);
    const timer = setInterval(() => setFrame((v) => v + 1), stepMs);
    return () => clearInterval(timer);
  }, [active]);
  return frame;
};
