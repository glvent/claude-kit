// Finds each host internal by the shape of its definition, in the module that
// defines it, and exposes it on `globalThis.__veneerHost`. Minified names
// change with every Claude Code build; these shapes have to hold instead.
// Every finder first checks for a literal, so 70 MB of source is not run
// through each regex.
import type { Feature } from "../../types.ts";
import { hostPatch, one } from "../inject.ts";
import { id } from "../rewrite.ts";

const re = (source: string, flags = ""): RegExp => new RegExp(source.replaceAll("ID", id), flags);
// A name at the start of a `var` list entry or statement.
const START = "(?<![$\\w.])";

/** What components may import from `react`. src/host/react.ts has the same list. */
export const REACT_HOOKS = [
  "use",
  "useCallback",
  "useContext",
  "useEffect",
  "useId",
  "useLayoutEffect",
  "useMemo",
  "useReducer",
  "useRef",
  "useState",
  "useSyncExternalStore",
];
const REACT = [...REACT_HOOKS, "Component", "createContext", "createElement", "memo"];

// React: every hook is `name=function(args){return dispatcher.H.hook(args)}`.
const hostReact = hostPatch("hostReact", "host:react", (src) => {
  if (!src.includes(".H.useState(")) return null;
  if (!one(src, re(`${START}ID=function\\(t\\)\\{return ID\\.H\\.useState\\(t\\)\\}`), "useState")) return null;
  const found: Record<string, string> = {};
  for (const [, local, , hook] of src.matchAll(re(`${START}(ID)=function\\(([\\w,]*)\\)\\{return ID\\.H\\.(\\w+)\\(\\2\\)\\}`, "g")))
    found[hook as string] = local as string;
  const shapes: Record<string, string> = {
    // Component and PureComponent share a constructor shape; only Component gets the flag.
    Component: `(?<![$\\w])(ID)\\.prototype\\.isReactComponent=\\{\\}`,
    createContext: `${START}(ID)=function\\(t\\)\\{return t=\\{\\$\\$typeof:ID,_currentValue:t,`,
    createElement: `${START}(ID)=function\\(t,e,n\\)\\{var r,o=\\{\\},f=null;if\\(e!=null\\)for\\(r in e\\.key!==void 0`,
    memo: `${START}(ID)=function\\(t,e\\)\\{return\\{\\$\\$typeof:ID,type:t,compare:e===void 0\\?null:e\\}\\}`,
  };
  for (const [name, shape] of Object.entries(shapes)) {
    const m = one(src, re(shape), name);
    if (m) found[name] = m[1] as string;
  }
  const pairs: Record<string, string> = {};
  for (const name of REACT) {
    if (found[name] === undefined) throw new Error(`react ${name} not found`);
    pairs[name] = found[name];
  }
  return pairs;
});

// The jsx runtime: `var el=Symbol.for(…element"),frag=Symbol.for("react.fragment");function jsx(o,t,s)`.
// One function serves both jsx and jsxs.
const hostJsx = hostPatch("hostJsx", "host:jsx", (src) => {
  if (!src.includes('Symbol.for("react.fragment");function ')) return null;
  const m = one(
    src,
    re(`var ID=Symbol\\.for\\("react\\.transitional\\.element"\\),(ID)=Symbol\\.for\\("react\\.fragment"\\);function (ID)\\(o,t,s\\)`),
    "jsx",
  );
  return m && { jsx: m[2] as string, jsxs: m[2] as string, Fragment: m[1] as string };
});

// Ink's Text is the memo of the function that resolves theme colors: `var Text=memo(themedText);`.
const hostText = hostPatch("hostText", "host:ink", (src) => {
  if (!src.includes('"use no memo";let{color:')) return null;
  const m = one(
    src,
    re(
      `function (ID)\\(h\\)\\{"use no memo";let\\{color:b,backgroundColor:v,dimColor:R\\}=h;if\\(!b&&!v&&!R\\)return ID\\(h,void 0,void 0,void 0\\);let M=ID\\(ID\\)\\.resolvedTheme[^}]*\\}var (ID)=ID\\(\\1\\);`,
    ),
    "Text",
  );
  return m && { Text: m[2] as string };
});

// Ink's Box: the alias that follows the themed box function.
const hostBox = hostPatch("hostBox", "host:ink", (src) => {
  if (!src.includes("(h.backgroundColor,b)})}var ")) return null;
  const m = one(src, re(`backgroundColor:ID\\(h\\.backgroundColor,b\\)\\}\\)\\}var (ID)=ID;`), "Box");
  return m && { Box: m[1] as string };
});

const hostTerminalSize = hostPatch("hostTerminalSize", "host:terminal", (src) => {
  if (!src.includes('throw Error("useTerminalSize must')) return null;
  const m = one(src, re(`function (ID)\\(\\)\\{let (ID)=ID\\(ID\\);if\\(!\\2\\)throw Error\\("useTerminalSize must`), "useTerminalSize");
  return m && { useTerminalSize: m[1] as string };
});

// title(sessionId): the custom title, else the generated one. The function after it is its only caller shape.
const hostSessionTitle = hostPatch("hostSessionTitle", "host:session", (src) => {
  if (!src.includes(")?.name??")) return null;
  const m = one(
    src,
    re(`function (ID)\\(e\\)\\{return ID\\(e\\)\\?\\?ID\\(e\\)\\}function ID\\(\\)\\{return ID\\(\\)\\?\\.name\\?\\?\\1\\(`),
    "sessionTitle",
  );
  return m && { sessionTitle: m[1] as string };
});

const hostSessionId = hostPatch("hostSessionId", "host:session", (src) => {
  if (!src.includes("if(e?.session)return e.session.id;")) return null;
  const m = one(src, re(`function (ID)\\(\\)\\{let e=ID(?:\\?\\.)?\\(\\);if\\(e\\?\\.session\\)return e\\.session\\.id;`), "sessionId");
  return m && { sessionId: m[1] as string };
});

const hostTitleChange = hostPatch("hostTitleChange", "host:session", (src) => {
  if (!src.includes(".sessionTitleChanged.subscribe(")) return null;
  const m = one(src, re(`function (ID)\\(e\\)\\{return ID\\(\\)\\.sessionTitleChanged\\.subscribe\\(e\\)\\}`), "onTitleChange");
  return m && { onTitleChange: m[1] as string };
});

const hostGitBranch = hostPatch("hostGitBranch", "host:git", (src) => {
  if (!src.includes('"rev-parse","--abbrev-ref","HEAD"]')) return null;
  const m = one(
    src,
    re(
      `${START}(ID)=async\\(e,n\\)=>\\{if\\(e===void 0\\)return ID\\(\\);let\\{stdout:r,code:o\\}=await ID\\(ID\\(\\),\\[\\.\\.\\.ID,"rev-parse","--abbrev-ref","HEAD"\\]`,
    ),
    "gitBranch",
  );
  return m && { gitBranch: m[1] as string };
});

// useStore(store, select). 2.1.332 keeps the selection in a class instance; earlier builds used an object literal.
const hostStore = hostPatch("hostStore", "host:store", (src) => {
  if (!src.includes(".current===null)")) return null;
  const m = one(
    src,
    re(
      `function (ID)\\(ID,ID\\)\\{let ID=ID\\(ID\\),ID=ID\\(null\\);if\\(ID\\.current===null\\)ID\\.current=(?:\\{select:ID,last:null,source:null|new ID\\(ID,ID\\);let ID=ID\\.current;if\\(ID\\.select=)`,
    ),
    "useStore",
  );
  return m && { useStore: m[1] as string };
});

export const patches = [
  hostReact,
  hostJsx,
  hostText,
  hostBox,
  hostTerminalSize,
  hostSessionTitle,
  hostSessionId,
  hostTitleChange,
  hostGitBranch,
  hostStore,
];

// `unique`: a binding has one defining module. A second match would bind the wrong thing.
export const features: Feature[] = [
  { name: "host:react", patches: ["hostReact"], unique: true, host: REACT },
  { name: "host:jsx", patches: ["hostJsx"], unique: true, host: ["jsx", "jsxs", "Fragment"] },
  { name: "host:ink", patches: ["hostText", "hostBox"], unique: true, host: ["Text", "Box"] },
  { name: "host:terminal", patches: ["hostTerminalSize"], unique: true, host: ["useTerminalSize"] },
  {
    name: "host:session",
    patches: ["hostSessionTitle", "hostSessionId", "hostTitleChange"],
    unique: true,
    host: ["sessionTitle", "sessionId", "onTitleChange"],
  },
  { name: "host:git", patches: ["hostGitBranch"], unique: true, host: ["gitBranch"] },
  { name: "host:store", patches: ["hostStore"], unique: true, host: ["useStore"] },
];
