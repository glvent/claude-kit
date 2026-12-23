// Finds each host internal by the shape of its definition, in the module that
// defines it, and exposes it on `globalThis.__claudeSkinHost`. Minified names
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
    re(`var ID=Symbol\\.for\\("react\\.transitional\\.element"\\),(ID)=Symbol\\.for\\("react\\.fragment"\\);function (ID)\\(ID,ID,ID\\)\\{`),
    "jsx",
  );
  return m && { jsx: m[2] as string, jsxs: m[2] as string, Fragment: m[1] as string };
});

// Ink's Text is the memo of the function that resolves theme colors: `var Text=memo(themedText);`.
// The destructured locals are renamed between builds (2.1.335: x, A, P where 2.1.332 had v, R, M).
const hostText = hostPatch("hostText", "host:ink", (src) => {
  if (!src.includes("resolvedTheme") || !src.includes("let{color:")) return null;
  const m = one(
    src,
    re(
      `function (ID)\\((ID)\\)\\{(?:"use no memo";)?let\\{color:(ID),backgroundColor:(ID),dimColor:(ID)\\}=\\2;if\\(!\\3&&!\\4&&!\\5\\)return ID\\(\\2,void 0,void 0,void 0\\);let ID=ID\\(ID\\)\\.resolvedTheme[^}]*\\}var (ID)=ID\\(\\1\\);`,
    ),
    "Text",
  );
  return m && { Text: m[6] as string };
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
      `${START}(ID)=async\\((ID),ID\\)=>\\{if\\(\\2===void 0\\)return ID\\(\\);let\\{stdout:ID,code:ID\\}=await ID\\(ID\\(\\),\\[\\.\\.\\.ID,"rev-parse","--abbrev-ref","HEAD"\\]`,
    ),
    "gitBranch",
  );
  return m && { gitBranch: m[1] as string };
});

// useStore(store, select). 2.1.332 keeps the selection in a class instance; earlier builds used an object literal.
// 2.1.335 builds the instance from the notifier context alone and binds the store after.
const hostStore = hostPatch("hostStore", "host:store", (src) => {
  if (!src.includes(".current===null)")) return null;
  const m = one(
    src,
    re(
      `function (ID)\\(ID,ID\\)\\{(?:let ID=ID\\(ID\\),ID=ID\\(null\\);if\\(ID\\.current===null\\)ID\\.current=(?:\\{select:ID,last:null,source:null|new ID\\(ID,ID\\);let ID=ID\\.current;if\\(ID\\.select=)|let ID=ID\\(null\\);if\\(ID\\.current===null\\)ID\\.current=new ID\\(ID\\(ID\\)\\);let ID=ID\\.current;if\\(ID\\.select=ID,ID\\.source!==ID\\)ID\\.bind\\(ID\\);)`,
    ),
    "useStore",
  );
  return m && { useStore: m[1] as string };
});

// The engine's terminal image: `{ plugin, elementKey, source, columns, rows, alt }`.
// It draws `alt` dim where the terminal shows no pixels.
const hostImage = hostPatch("hostImage", "host:image", (src) => {
  if (!src.includes('"ink-raw-ansi",{rawText:')) return null;
  const m = one(
    src,
    re(`function (ID)\\(ID\\)\\{let\\{plugin:ID,elementKey:ID,columns:ID,rows:ID,alt:ID\\}=ID,ID=ID\\(ID\\),`),
    "Image",
  );
  return m && { Image: m[1] as string };
});

// The terminal's store, whose `cellPixels` is the size of one cell in pixels
// once the terminal has reported it.
const hostTerminalStore = hostPatch("hostTerminalStore", "host:cellPixels", (src) => {
  if (!src.includes(".cellPixels={width:")) return null;
  const m = one(
    src,
    re(`function ID\\(ID\\)\\{if\\(ID\\.width>0&&ID\\.height>0\\)(ID)\\(\\)\\.cellPixels=\\{width:`),
    "terminalStore",
  );
  return m && { terminalStore: m[1] as string };
});

// useAppState(select): the app store's getter, which throws outside its
// provider, read through the store hook. 2.1.335 hands the context and a
// thrower to a context-reading store hook instead.
const hostAppState = hostPatch("hostAppState", "host:appState", (src) => {
  if (!src.includes('"useAppState/useSetAppState cannot be called outside')) return null;
  const throws = `ReferenceError\\("useAppState/useSetAppState cannot be called outside of an <AppStateProvider />"\\)`;
  const m =
    one(src, re(`function (ID)\\(\\)\\{let e=ID\\(ID\\);if\\(!e\\)throw ${throws};return e\\}function (ID)\\(e\\)\\{let t=\\1\\(\\);return ID\\(t,e\\)\\}`), "useAppState") ??
    one(src, re(`function (ID)\\(\\)\\{throw ${throws}\\}function (ID)\\((ID)\\)\\{(?:let (ID)=)?(?:return )?ID\\(ID,\\3,\\1\\)(?:;return \\4)?\\}`), "useAppState");
  return m && { useAppState: m[2] as string };
});

// The PR link the footer draws: "PR #123", colored by review state and linked.
const hostPrLink = hostPatch("hostPrLink", "host:prLink", (src) => {
  if (!src.includes(",hidePrefix:")) return null;
  const m = one(
    src,
    re(`function (ID)\\((ID)\\)\\{let ID=ID\\(\\d+\\),\\{number:ID,url:ID,reviewState:ID,[^}]*hidePrefix:ID[^}]*\\}=\\2,`),
    "PrLink",
  );
  return m && { PrLink: m[1] as string };
});

// Detaches this background session's terminal with a message for the client
// that attached it: `detach({ message })`. Only a daemon worker has a client.
const hostDetach = hostPatch("hostDetach", "host:sessions", (src) => {
  if (!src.includes('{type:"detach-request",msg:')) return null;
  const m = one(
    src,
    re(`function (ID)\\((ID)\\)\\{if\\(!ID\\(\\)\\)return;let (ID)=\\2\\?\\.message\\?\\?ID\\(\\);if\\(ID\\(\\{type:"detach-request",msg:\\3,`),
    "detach",
  );
  return m && { detach: m[1] as string };
});

// Lists the live session records under ~/.claude/sessions whose process is still running.
const hostLiveSessions = hostPatch("hostLiveSessions", "host:sessions", (src) => {
  if (!src.includes("rejectTornLiveRecord:n?.rejectUnreadable===!0")) return null;
  const m = one(
    src,
    re(`async function (ID)\\((ID),(ID)\\)\\{let ID=await ID\\(\\{rejectUnreadable:\\3\\?\\.rejectUnreadable===!0,rejectTornLiveRecord:`),
    "liveSessions",
  );
  return m && { liveSessions: m[1] as string };
});

// usePreInput(handler): sees each key before the keybindings do; `true` consumes it.
// 2.1.335 adds an `escapeEndsChord` option after `isActive`.
const hostPreInput = hostPatch("hostPreInput", "host:sessions", (src) => {
  if (!src.includes(".registerPreDispatch({handler:(")) return null;
  const m = one(
    src,
    re(`function (ID)\\((ID),\\{isActive:ID=!0(?:,escapeEndsChord:ID)?\\}=\\{\\}\\)\\{let ID=ID\\(\\),\\[ID\\]=ID\\(\\(\\)=>\\(\\{handler:\\2\\}\\)\\);`),
    "usePreInput",
  );
  return m && { usePreInput: m[1] as string };
});

// useAttachRequests(): a plain session's background gesture, or null outside
// the REPL. `requestAttach(job)` moves this session to the background, as
// the left arrow does, and opens `job` in the agents view.
const hostAttach = hostPatch("hostAttach", "host:attach", (src) => {
  if (!src.includes("?.requestAttach(")) return null;
  const m = one(src, re(`\\{fields:ID\\}=ID,(ID)=(ID)\\(\\),`), "useAttachRequests");
  if (!m || !src.includes(`${m[1]}?.requestAttach(`)) return null;
  return { useAttachRequests: m[2] as string };
});

// enqueue(command): adds a command to the input queue, as a typed prompt
// does. Text that starts with "/" runs as a slash command.
const hostEnqueue = hostPatch("hostEnqueue", "host:queue", (src) => {
  if (!src.includes(".enqueueReportingAdmission(...e)")) return null;
  const m = one(src, re(`,(ID)=\\(\\.\\.\\.e\\)=>(ID)\\(\\)\\.enqueue\\(\\.\\.\\.e\\),ID=\\(\\.\\.\\.e\\)=>\\2\\(\\)\\.enqueueReportingAdmission\\(`), "enqueue");
  return m && { enqueue: m[1] as string };
});

// mainAgentId(): the id of this session's main agent, which owns typed prompts.
const hostMainAgent = hostPatch("hostMainAgent", "host:queue", (src) => {
  if (!src.includes(".identity.mainAgentId(")) return null;
  const m = one(
    src,
    re(`function (ID)\\(\\)\\{let e=ID\\(\\)\\?\\.sessionId;if\\(e\\)return ID\\(e\\);let t=ID\\(\\);return t\\.identity\\.mainAgentId\\(t\\.id\\)\\}`),
    "mainAgentId",
  );
  return m && { mainAgentId: m[1] as string };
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
  hostAppState,
  hostPrLink,
  hostDetach,
  hostLiveSessions,
  hostPreInput,
  hostAttach,
  hostImage,
  hostTerminalStore,
  hostEnqueue,
  hostMainAgent,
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
  { name: "host:appState", patches: ["hostAppState"], unique: true, host: ["useAppState"] },
  { name: "host:prLink", patches: ["hostPrLink"], unique: true, host: ["PrLink"] },
  {
    name: "host:sessions",
    patches: ["hostDetach", "hostLiveSessions", "hostPreInput"],
    unique: true,
    host: ["detach", "liveSessions", "usePreInput"],
  },
  { name: "host:attach", patches: ["hostAttach"], unique: true, host: ["useAttachRequests"] },
  { name: "host:image", patches: ["hostImage"], unique: true, host: ["Image"] },
  { name: "host:cellPixels", patches: ["hostTerminalStore"], unique: true, host: ["terminalStore"] },
  { name: "host:queue", patches: ["hostEnqueue", "hostMainAgent"], unique: true, host: ["enqueue", "mainAgentId"] },
];
