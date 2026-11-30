import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { features, slotCommandOutput, slotCommandText } from "./commands.ts";

// Each component whole, cut from Claude Code 2.1.332.
const { slots } = JSON.parse(fs.readFileSync(new URL("../fixtures/slots/commands.json", import.meta.url), "utf8")) as {
  slots: Record<"slotCommandOutput" | "slotCommandText", { module: string; excerpt: string }>;
};
const output = slots.slotCommandOutput.excerpt;
const row = slots.slotCommandText.excerpt;

describe("slotCommandOutput", () => {
  const gate = 'if(!__veneer.show("command.output",{content:a,command:f}))return null;';

  it("gates the output row right after the memo cache hook and the props", () => {
    const out = slotCommandOutput(output) as string;
    expect(out).toContain(`function $i(d){let b=k(9),{content:a,addMargin:m,systemLine:c,command:f,capProseWidth:h}=d;${gate}if(c){`);
    expect(out.replace(gate, "")).toBe(output);
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotCommandOutput(row)).toBeNull();
    expect(slotCommandOutput("var a={systemLine:1,capProseWidth:2};\nexport{a};\n")).toBeNull();
    // The props of the caller, not the component's destructuring.
    expect(slotCommandOutput("x=e($i,{content:m.text,addMargin:a,systemLine:V,command:X,capProseWidth:$e});")).toBeNull();
    const out = slotCommandOutput(output) as string;
    expect(slotCommandOutput(out)).toBe(out);
  });

  it("fails when the component is there twice", () => {
    expect(() => slotCommandOutput(output + output)).toThrow("command output: 2 matches in one module");
  });
});

describe("slotCommandText", () => {
  const slot = '__veneer.fill("command.text",{text:L},()=>e(n,{color:"text",children:L}))';

  it("routes both text nodes of the row through the slot, keeping the stock text as its default", () => {
    const out = slotCommandText(row) as string;
    expect(out).toContain(`N=e(g,{flexGrow:1,backgroundColor:"userMessageBackground",children:${slot}})`);
    expect(out).toContain(`q=r(n,{children:[K," ",${slot}]})`);
    expect(out.split(slot)).toHaveLength(3);
    expect(out.replaceAll(slot, 'e(n,{color:"text",children:L})')).toBe(row);
  });

  it("leaves what follows the component alone", () => {
    const after = 'function Dh(d){return e(n,{color:"text",children:L})}\nexport{x};\n';
    const out = slotCommandText(row.replace("function x(){}\nexport{x};\n", after)) as string;
    expect(out.endsWith(after)).toBe(true);
  });

  it("returns null elsewhere and its own result unchanged", () => {
    expect(slotCommandText(output)).toBeNull();
    expect(slotCommandText("var a={addMargin:1,followsSpeakerLabel:2};\nexport{a};\n")).toBeNull();
    const out = slotCommandText(row) as string;
    expect(slotCommandText(out)).toBe(out);
  });

  it("fails when the component matched but its row did not", () => {
    expect(() => slotCommandText(row.replace('[K," ",e(n,', "[K,e(n,"))).toThrow("command row: pointer row not found");
    expect(() => slotCommandText(row.replace('children:e(n,{color:"text",children:L})})', "children:L})"))).toThrow(
      "command row: expected two text nodes, found 1",
    );
    expect(() => slotCommandText(row.replaceAll("}function ", "};function "))).toThrow("command row: end of component not found");
    expect(() => slotCommandText(row + row)).toThrow("command row: 2 matches in one module");
  });
});

describe("the commands features", () => {
  it("keep the legacy names, so the legacy patches become their fallbacks", () => {
    expect(features).toEqual([
      { name: "commandOutput", patches: ["slotCommandOutput"], unique: true, slots: ["command.output"] },
      {
        name: "commandGold",
        patches: ["slotCommandText"],
        unique: true,
        slots: ["command.text"],
        requires: ["host:react", "host:jsx", "host:ink"],
      },
    ]);
  });
});
