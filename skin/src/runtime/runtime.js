// The part of claude-skin that lives inside the Claude Code binary. `claude-skin apply`
// minifies this file and injects it into every module that has a slot; the
// first copy to run wins. It holds no look: it loads the bundle from disk on
// first slot use and hands each slot to it. Whatever goes wrong, the slot
// draws the stock UI and the reason goes to runtime.log, never to the screen.
//
// render.ts fills in the three arguments at the bottom. Plain JavaScript with
// no imports and no top-level names: it runs as part of a host module, where
// any declaration could collide with a minified local.
globalThis.__claudeSkin ??= ((ABI, SLOTS, HOST) => {
  const H = (globalThis.__claudeSkinHost ??= {});
  const builtin = (name) => process.getBuiltinModule(name);
  const fs = builtin("node:fs");
  const path = builtin("node:path");
  const dir = process.env.CLAUDE_SKIN_HOME || path.join(process.env.TWEAKCC_CONFIG_DIR || path.join(builtin("node:os").homedir(), ".tweakcc"), "claude-skin");

  const log = (message) => {
    try {
      fs.appendFileSync(path.join(dir, "runtime.log"), `${new Date().toISOString()} ${message}\n`);
    } catch {
      // Nowhere to report to. The stock UI still draws.
    }
  };
  const text = (err) => (err && err.stack) || String(err);

  const registry = { fill: new Map(), props: new Map(), value: new Map(), gate: new Map() };
  // A feature that failed once is off until restart: half a feature is worse than stock.
  const dead = new Set();
  const fail = (entry, name, err) => {
    if (dead.has(entry.feature)) return;
    dead.add(entry.feature);
    log(`feature ${entry.feature} is off until restart: slot ${name}: ${text(err)}`);
  };

  // A binding counts only when its module has run and the getter yields something.
  const bound = (name) => {
    try {
      return H[name] !== undefined;
    } catch {
      return false;
    }
  };

  let loaded = false;
  const load = () => {
    if (loaded) return;
    loaded = true;
    // The kill switch, for a bundle that breaks the prompt.
    if (process.env.CLAUDE_SKIN === "0") return;
    const file = path.join(dir, "bundle.cjs");
    try {
      if (!fs.existsSync(file)) return log(`no bundle at ${file}: stock UI. Run \`claude-skin build\`.`);
      // Not import.meta.require: in Bun's compiled binary, reading import.meta
      // from this closure after its module has run can segfault (seen in
      // 2.1.332 when the first slot call came from the agents view).
      const require = builtin("node:module").createRequire(file);
      const bundle = require(file);
      if (bundle.abi !== ABI) return log(`bundle has ABI ${bundle.abi}, this binary has ${ABI}: stock UI. Run \`claude-skin up\`.`);
      bundle.register({
        abi: ABI,
        slots: SLOTS,
        host: HOST.filter(bound),
        log,
        add(feature, kind, name, fn) {
          if (registry[kind] && typeof fn === "function") registry[kind].set(name, { fn, feature });
        },
      });
    } catch (err) {
      for (const slots of Object.values(registry)) slots.clear();
      log(`bundle failed to load: stock UI: ${text(err)}`);
    }
  };

  const find = (kind, name) => {
    load();
    const entry = registry[kind].get(name);
    return entry && !dead.has(entry.feature) ? entry : undefined;
  };

  // Made on first use: the host's React may not have run when this module does.
  let Boundary;
  const boundary = () =>
    (Boundary ??= class extends H.Component {
      constructor(props) {
        super(props);
        this.state = { failed: false };
      }
      static getDerivedStateFromError() {
        return { failed: true };
      }
      componentDidCatch(err) {
        fail(this.props.entry, this.props.name, err);
      }
      render() {
        const { entry, props, stock } = this.props;
        if (this.state.failed || dead.has(entry.feature)) return stock();
        return H.jsx(entry.fn, { ...props, stock });
      }
    });

  // A render slot's stock: the engine's own render hook, run as a component of
  // its own so the hooks it calls never shift the caller's hook order.
  const Stock = ({ input, draw, submittedBy, run }) => run(input, draw, submittedBy);
  let RenderBoundary;
  const renderBoundary = () =>
    (RenderBoundary ??= class extends H.Component {
      constructor(props) {
        super(props);
        this.state = { failed: false };
      }
      static getDerivedStateFromError() {
        return { failed: true };
      }
      componentDidCatch(err) {
        fail(this.props.entry, this.props.name, err);
      }
      render() {
        const { entry, input, draw, submittedBy, run } = this.props;
        const stock = (next) => H.jsx(Stock, { input: next ?? input, draw, submittedBy, run });
        if (this.state.failed || dead.has(entry.feature)) return stock();
        return H.jsx(entry.fn, { input, props: input.props, stock });
      }
    });

  const call = (kind, name, stock, ctx) => {
    const entry = find(kind, name);
    if (!entry) return stock;
    try {
      return entry.fn(stock, ctx);
    } catch (err) {
      fail(entry, name, err);
      return stock;
    }
  };

  return {
    abi: ABI,
    slots: SLOTS,
    /** A `fill` slot: the bundle's component, given `props` and `stock`, or what `stock()` draws. */
    fill(name, props, stock) {
      const entry = find("fill", name);
      if (!entry) return stock();
      try {
        return H.jsx(boundary(), { entry, name, props, stock });
      } catch (err) {
        fail(entry, name, err);
        return stock();
      }
    },
    /**
     * The engine's render hook for one component: `run(input, draw,
     * submittedBy)` draws it. With a `fill` registered for
     * `render.<component>`, the bundle's component draws instead, given
     * `{ input, props, stock }`; `stock(nextInput?)` draws the engine's row.
     * The choice is fixed once the bundle loads, and a feature that fails
     * later keeps the same component, so the caller's hook order never changes.
     */
    render(input, draw, submittedBy, run) {
      load();
      const name = `render.${input.component}`;
      const entry = registry.fill.get(name);
      if (!entry) return run(input, draw, submittedBy);
      return H.jsx(renderBoundary(), { entry, name, input, draw, submittedBy, run });
    },
    props: (name, stock, ctx) => call("props", name, stock, ctx),
    value: (name, stock, ctx) => call("value", name, stock, ctx),
    /** A `gate` slot: whether the stock element shows. Stock is shown. */
    show: (name, ctx) => call("gate", name, true, ctx) !== false,
  };
})(__CLAUDE_SKIN_ABI__, __CLAUDE_SKIN_SLOTS__, __CLAUDE_SKIN_HOST__);
