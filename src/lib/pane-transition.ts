import { flushSync } from "react-dom";

type Pane = "workspace" | "view" | "tab" | "settings";

let active: { pane: Pane; target?: string; transition: ViewTransition; commit: () => void } | undefined;
let input: "keyboard" | "pointer" = "keyboard";

export function setPaneTransitionInput(next: typeof input) {
  input = next;
}

export function transitionPane(
  pane: Pane,
  update: () => void,
  { changed = true, target }: { changed?: boolean; target?: string } = {},
) {
  const root = document.documentElement;

  if (active) {
    // Automatic tabs can report the same value on both pointer down and focus.
    if (target !== undefined && active.pane === pane && active.target === target) return;
    const previous = active;
    active = undefined;
    previous.transition.skipTransition();
    delete root.dataset.folddeckTransition;
    // An interrupted transition can still have a pending DOM update.
    flushSync(() => {
      previous.commit();
      update();
    });
    return;
  }

  if (!changed || input === "keyboard" || !document.startViewTransition || document.hidden ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    update();
    return;
  }

  let applied = false;
  const commit = () => {
    if (applied) return;
    applied = true;
    update();
  };

  root.dataset.folddeckTransition = pane;
  const transition = document.startViewTransition(() => flushSync(commit));
  active = { pane, target, transition, commit };

  const clear = () => {
    if (active?.transition !== transition) return;
    active = undefined;
    delete root.dataset.folddeckTransition;
  };
  void transition.ready.catch(() => {});
  void transition.finished.then(clear, clear);
}
