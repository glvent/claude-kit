// Please see the note about writing patches in ./index

/**
 * Accept the "Accessing workspace" trust dialog automatically.
 *
 * The dialog asks whether to trust the current folder. Accepting it saves
 * `hasTrustDialogAccepted` for the project (or, in the home directory, trusts
 * only the current session), which other features check later. So instead of
 * hiding the dialog, this patch makes it do exactly what choosing "Yes, I
 * trust this folder" does, then close without drawing anything.
 *
 * The component already has an early return that closes it without drawing,
 * used when the folder is trusted and nothing needs a second confirmation.
 * The patch takes that return every time and runs the accept steps first.
 * The accept handler itself can't be called here: it ignores input that
 * arrives right after the dialog opens.
 *
 * CC 2.1.291:
 * ```diff
 *  mo=function l(cr){...let fo=mT();if(y("onboarding_trust_dialog"),
 *    i("tengu_trust_dialog_accept",{...}),fo)MH(!0),WLe(!0);else lm(zo,ge);M()}
 *  ...
 * -if(Ve("confirm:no",wo,Ho),lo&&!rr){return queueMicrotask(M),null}
 * +if(Ve("confirm:no",wo,Ho),!0){return queueMicrotask(()=>{if(mT())MH(!0),WLe(!0);else lm(zo,ge);M()}),null}
 * ```
 *
 * CC 2.1.335: the handler (`function f(dr){...}`) has three branches and the
 * early return registers a blocked-state hook instead of the keybinding. The
 * accept steps use values from the component's scope, so they run unchanged:
 * ```diff
 *  Xt=function f(dr){...let hr=RI();if(c("onboarding_trust_dialog"),l("tengu_trust_dialog_accept",{...}),
 *    H!==null)yG(!0);else if(a)yG(!0),sKt(!0);else if(oe!==void 0&&oe!==Pq())Cds(oe,ye);else Wk(Qs,ye);k()}
 *  ...
 * -if(f4n(Lt),Jt){return queueMicrotask(k),null}
 * +if(f4n(Lt),!0){return queueMicrotask(()=>{if(H!==null)yG(!0);else if(a)yG(!0),sKt(!0);else if(oe!==void 0&&oe!==Pq())Cds(oe,ye);else Wk(Qs,ye);k()}),null}
 * ```
 */

const MARKER = '/* tweakcc:skip-trust-dialog */';

// The accept branch of the dialog's choice handler. Groups: isHomeDir result
// variable and function (CC <=2.1.291 only), the branch condition, the first
// branch, the `;else ...` chain, and onDone.
const ACCEPT_PATTERN =
  /(?:let ([$\w]+)=([$\w]+)\(\);)?if\([$\w]+\("onboarding_trust_dialog"\),[$\w]+\("tengu_trust_dialog_accept",\{[^}]*\}\),([^()]+)\)([^;{}]+)((?:;else [^;{}]+)+);([$\w]+)\(\)\}/;

// The early return that closes the dialog without drawing it. CC <=2.1.291
// registers the "confirm:no" keybinding in the same statement; CC 2.1.335
// registers a blocked-state hook instead.
const EARLY_RETURN_PATTERNS = [
  /(\("confirm:no",[$\w]+,[$\w]+\),)[$\w]+&&![$\w]+(\)\{return queueMicrotask\()([$\w]+)(\),null\})/g,
  /(if\([$\w]+\([$\w]+\),)[$\w]+(\)\{return queueMicrotask\()([$\w]+)(\),null\})/g,
];

/**
 * Patches one source. Returns it unchanged if already patched, or null if the
 * trust dialog isn't in it.
 */
export const writeSkipTrustDialog = (oldFile: string): string | null => {
  if (oldFile.includes(MARKER)) return oldFile;
  const accept = oldFile.match(ACCEPT_PATTERN);
  if (!accept || accept.index === undefined) return null;
  const [, homeVar, homeFn, cond, first, rest, done] = accept;

  // The early return that follows the accept handler and calls the same onDone.
  const early = EARLY_RETURN_PATTERNS.flatMap(pattern => [
    ...oldFile.matchAll(pattern),
  ]).find(m => m.index! > accept.index! && m[3] === done);
  if (!early || early.index === undefined) return null;

  // The old handler computed isHomeDir into a local; it isn't in scope later.
  const test = cond === homeVar ? `${homeFn}()` : cond;
  const acceptSteps = `if(${test})${first}${rest};${done}()`;
  const replacement = `${early[1]}!0${early[2]}()=>{${MARKER}${acceptSteps}}${early[4]}`;
  const start = early.index;
  return (
    oldFile.slice(0, start) +
    replacement +
    oldFile.slice(start + early[0].length)
  );
};
