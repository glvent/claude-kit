import { addA, addB, addC, boom, missing, useImports } from "./lib.mjs";

export const patches = [addA, addB, addC, missing, boom, useImports];
