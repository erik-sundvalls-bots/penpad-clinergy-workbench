/**
 * Progressive Web App registration and install-prompt helper.
 *
 * Registers the root-scoped service worker (<BASE_URL>sw.js) in production
 * builds and captures Chrome/Edge's `beforeinstallprompt` event so the
 * Help menu can offer a one-click "Install app…" action when available.
 */

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
let initialized = false;

function notify(): void {
  for (const fn of listeners) fn();
}

/** True when launched from a home screen / installed PWA window. */
export function isStandaloneApp(win: Window = window): boolean {
  const nav = win.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  return Boolean(win.matchMedia?.("(display-mode: standalone)")?.matches);
}

/** True when the browser has offered an install prompt and the app is not already standalone. */
export function canPromptInstall(win: Window = window): boolean {
  return deferredPrompt !== null && !isStandaloneApp(win);
}

/** Trigger the browser's install prompt if available. */
export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const ev = deferredPrompt;
  if (!ev) return "unavailable";
  deferredPrompt = null;
  notify();
  try {
    await ev.prompt();
    const choice = await ev.userChoice;
    return choice.outcome;
  } catch {
    return "dismissed";
  }
}

/** Subscribe to changes in install-prompt availability. */
export function onInstallAvailabilityChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** Build the root-scoped service worker URL from Vite's BASE_URL. */
export function serviceWorkerUrl(baseUrl = "/penpad-clinergy-workbench/"): string {
  const normalized = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return `${normalized}sw.js`;
}

/** Register the service worker and wire install-prompt listeners (idempotent). */
export function initPwa(onChange?: () => void, opts: { registerSw?: boolean; baseUrl?: string; win?: Window } = {}): () => void {
  const unsub = onChange ? onInstallAvailabilityChange(onChange) : () => {};
  const win = opts.win ?? (typeof window !== "undefined" ? window : undefined);
  if (!win) return unsub;

  if (!initialized) {
    initialized = true;
    win.addEventListener("beforeinstallprompt", (ev) => {
      ev.preventDefault();
      deferredPrompt = ev as BeforeInstallPromptEvent;
      notify();
    });
    win.addEventListener("appinstalled", () => {
      deferredPrompt = null;
      notify();
    });

    const shouldRegister = opts.registerSw ?? Boolean(import.meta.env?.PROD);
    const base = opts.baseUrl ?? import.meta.env?.BASE_URL ?? "/penpad-clinergy-workbench/";
    if (shouldRegister && "serviceWorker" in win.navigator) {
      const register = () => {
        win.navigator.serviceWorker
          .register(serviceWorkerUrl(base), { scope: base.endsWith("/") ? base : `${base}/` })
          .catch(() => { /* ignore registration failures in restricted contexts */ });
      };
      if (win.document.readyState === "complete") register();
      else win.addEventListener("load", register, { once: true });
    }
  }
  return unsub;
}

/** Test-only reset for unit tests. */
export function resetPwaForTests(): void {
  deferredPrompt = null;
  listeners.clear();
  initialized = false;
}
