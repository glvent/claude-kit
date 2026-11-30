// The part of veneer that lives inside the Claude Code binary. `veneer apply`
// minifies this file and injects it into every module that has a slot; the
// first copy to run wins. It holds no look: it loads the bundle from disk on
// first slot use and hands each slot to it. Whatever goes wrong, the slot
// draws the stock UI and the reason goes to runtime.log, never to the screen.
//
// render.ts fills in the three arguments at the bottom. Plain JavaScript with
// no imports and no top-level names: it runs as part of a host module, where
// any declaration could collide with a minified local.
globalThis.__veneer ??= ((ABI, SLOTS, HOST) => {
  const H = (globalThis.__veneerHost ??= {});
  const builtin = (name) => process.getBuiltinModule(name);
  const fs = builtin("node:fs");
  const path = builtin("node:path");
  const dir = process.env.VENEER_HOME || path.join(builtin("node:os").homedir(), ".tweakcc", "veneer");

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
    if (process.env.VENEER === "0") return;
    const file = path.join(dir, "bundle.cjs");
    try {
      if (!fs.existsSync(file)) return log(`no bundle at ${file}: stock UI. Run \`veneer build\`.`);
      // Not import.meta.require: in Bun's compiled binary, reading import.meta
      // from this closure after its module has run can segfault (seen in
      // 2.1.332 when the first slot call came from the agents view).
      const require = builtin("node:module").createRequire(file);
      const bundle = require(file);
      if (bundle.abi !== ABI) return log(`bundle has ABI ${bundle.abi}, this binary has ${ABI}: stock UI. Run \`veneer up\`.`);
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
    props: (name, stock, ctx) => call("props", name, stock, ctx),
    value: (name, stock, ctx) => call("value", name, stock, ctx),
    /** A `gate` slot: whether the stock element shows. Stock is shown. */
    show: (name, ctx) => call("gate", name, true, ctx) !== false,
  };
})(__VENEER_ABI__, __VENEER_SLOTS__, __VENEER_HOST__);
