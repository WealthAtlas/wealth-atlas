import { useSyncExternalStore } from 'react';

/** Chromium's install event; not in the DOM typings. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

let deferred: BeforeInstallPromptEvent | undefined;
const listeners = new Set<() => void>();

function set(next: BeforeInstallPromptEvent | undefined): void {
  deferred = next;
  listeners.forEach(listener => listener());
}

// Listened for on import, before React mounts: the event fires once, early, and is not repeated.
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault(); // the app offers the install itself, instead of the browser's infobar
  set(event as BeforeInstallPromptEvent);
});
window.addEventListener('appinstalled', () => set(undefined));

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Opens the browser's install dialog, or `undefined` when it cannot be offered:
 * already installed, or a browser without the event (Safari, Firefox).
 */
export function useInstallPrompt(): (() => void) | undefined {
  const event = useSyncExternalStore(subscribe, () => deferred);
  if (!event) return undefined;
  return () => {
    set(undefined); // a prompt can be shown only once
    event.prompt().catch(() => undefined); // dismissed or refused: nothing to undo
  };
}
