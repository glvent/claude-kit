import { afterEach, describe, expect, it, vi } from 'vitest';

import { writeSkipTrustDialog } from './skipTrustDialog';

// Excerpt of the trust dialog chunk in Claude Code 2.1.291, with its imports
// and React plumbing replaced by stubs that record what the dialog does.
const CHUNK =
  'function zo(mr){return{...mr,hasTrustDialogAccepted:!0}}' +
  'function Uo($o,t){let{onDone:M}=$o,ge="storage",lo=t.trusted,rr=t.backstop;' +
  'let mo=function l(cr){let fo=mT();if(y("onboarding_trust_dialog"),' +
  'i("tengu_trust_dialog_accept",{isHomeDir:fo,hasMcpServers:!1}),fo)MH(!0),WLe(!0);else lm(zo,ge);M()};' +
  'let Ho={context:"Confirmation"};if(Ve("confirm:no",mo,Ho),lo&&!rr){return queueMicrotask(M),null}' +
  'return"dialog"}';

/** Evaluates the chunk with recording stubs and renders the dialog once. */
const render = async (
  source: string,
  { homeDir = false, trusted = false, backstop = false } = {}
) => {
  const calls: string[] = [];
  const Uo = new Function(
    'mT',
    'MH',
    'WLe',
    'lm',
    'y',
    'i',
    'Ve',
    `${source};return Uo;`
  )(
    () => homeDir,
    (v: boolean) => calls.push(`MH(${v})`),
    (v: boolean) => calls.push(`WLe(${v})`),
    (fn: (c: object) => object, storage: string) =>
      calls.push(`lm(${JSON.stringify(fn({}))},${storage})`),
    () => {},
    () => {},
    () => {}
  );
  const rendered = Uo(
    { onDone: () => calls.push('onDone') },
    { trusted, backstop }
  );
  await new Promise(resolve => queueMicrotask(() => resolve(undefined)));
  return { rendered, calls };
};

describe('writeSkipTrustDialog', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('saves project trust and closes without drawing', async () => {
    const { rendered, calls } = await render(writeSkipTrustDialog(CHUNK)!);
    expect(rendered).toBeNull();
    expect(calls).toEqual([
      'lm({"hasTrustDialogAccepted":true},storage)',
      'onDone',
    ]);
  });

  it('trusts only the session in the home directory', async () => {
    const { calls } = await render(writeSkipTrustDialog(CHUNK)!, {
      homeDir: true,
    });
    expect(calls).toEqual(['MH(true)', 'WLe(true)', 'onDone']);
  });

  it('accepts when a trusted folder asks for a second confirmation', async () => {
    const { rendered, calls } = await render(writeSkipTrustDialog(CHUNK)!, {
      trusted: true,
      backstop: true,
    });
    expect(rendered).toBeNull();
    expect(calls).toContain('onDone');
  });

  it('draws the dialog when unpatched', async () => {
    const { rendered } = await render(CHUNK);
    expect(rendered).toBe('dialog');
  });

  it('is idempotent', () => {
    const patched = writeSkipTrustDialog(CHUNK)!;
    expect(writeSkipTrustDialog(patched)).toBe(patched);
  });

  it('returns null when the dialog is missing', () => {
    expect(writeSkipTrustDialog('function a(){}')).toBeNull();
  });
});

// Excerpt of the trust dialog in Claude Code 2.1.335 (module chunk-ha2w115v.js):
// the accept handler with three branches and the early return after the
// blocked-state hook. Everything else is replaced by stubs that record calls.
const CHUNK_2335 =
  'function zs(i){let{onDone:k,props:{a,H,oe,Wt,sr},ye}=i,Xt;' +
  'Xt=function f(dr){let hr=RI();if(c("onboarding_trust_dialog"),l("tengu_trust_dialog_accept",{isHomeDir:hr,hasMcpServers:Q}),' +
  'H!==null)yG(!0);else if(a)yG(!0),sKt(!0);else if(oe!==void 0&&oe!==Pq())Cds(oe,ye);else Wk(Qs,ye);k()};' +
  'let Jt=Wt&&!sr,Lt;if(f4n(Lt),Jt){return queueMicrotask(k),null}' +
  'return"dialog"}';

describe('writeSkipTrustDialog (CC 2.1.335)', () => {
  const run = async (
    source: string,
    props: Record<string, unknown>
  ): Promise<{ rendered: unknown; calls: string[] }> => {
    const calls: string[] = [];
    const rec =
      (name: string) =>
      (...args: unknown[]) =>
        calls.push(`${name}(${args.map(a => JSON.stringify(a)).join(',')})`);
    const zs = new Function(
      'RI',
      'c',
      'l',
      'Q',
      'yG',
      'sKt',
      'Pq',
      'Cds',
      'Wk',
      'Qs',
      'f4n',
      `${source};return zs;`
    )(
      () => false,
      () => {},
      () => {},
      false,
      rec('yG'),
      rec('sKt'),
      () => 'shown-key',
      rec('Cds'),
      rec('Wk'),
      'Qs',
      () => {}
    );
    const rendered = zs({
      onDone: () => calls.push('onDone'),
      ye: 'storage',
      props,
    });
    await new Promise(resolve => queueMicrotask(() => resolve(undefined)));
    return { rendered, calls };
  };

  const patched = writeSkipTrustDialog(CHUNK_2335)!;

  it('patches the early return and carries the three accept branches', () => {
    expect(patched).toContain(
      'if(f4n(Lt),!0){return queueMicrotask(()=>{/* tweakcc:skip-trust-dialog */if(H!==null)yG(!0);else if(a)yG(!0),sKt(!0);else if(oe!==void 0&&oe!==Pq())Cds(oe,ye);else Wk(Qs,ye);k()}),null}'
    );
  });

  it('saves project trust and closes without drawing (executes)', async () => {
    const { rendered, calls } = await run(patched, {
      a: false,
      H: null,
      oe: undefined,
    });
    expect(rendered).toBeNull();
    expect(calls).toEqual(['Wk("Qs","storage")', 'onDone']);
  });

  it('trusts the named repository when one is shown (executes)', async () => {
    const { calls } = await run(patched, { a: false, H: null, oe: 'repo-key' });
    expect(calls).toEqual(['Cds("repo-key","storage")', 'onDone']);
  });

  it('trusts the session in the home directory (executes)', async () => {
    const { calls } = await run(patched, { a: true, H: null, oe: undefined });
    expect(calls).toEqual(['yG(true)', 'sKt(true)', 'onDone']);
  });

  it('trusts the session when already trusted by an outer state (executes)', async () => {
    const { calls } = await run(patched, { a: false, H: {}, oe: undefined });
    expect(calls).toEqual(['yG(true)', 'onDone']);
  });

  it('draws the dialog when unpatched (executes)', async () => {
    const { rendered, calls } = await run(CHUNK_2335, {
      a: false,
      H: null,
      oe: undefined,
    });
    expect(rendered).toBe('dialog');
    expect(calls).toEqual([]);
  });

  it('is idempotent', () => {
    expect(writeSkipTrustDialog(patched)).toBe(patched);
  });
});
