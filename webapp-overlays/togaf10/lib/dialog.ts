/**
 * Web-safe dialogs for the browser build at oxenwaldt.com/<slug>/app.
 *
 * react-native's Alert is a NO-OP on web. The shim Metro bundles is literally
 * `class { static alert() {} }` - an empty body, measured 15 November 2026 as
 * module 462 of the served azureai entry bundle. So every `Alert.alert` in a
 * `.web.tsx` file silently does nothing: the user presses Delete account, no
 * dialog appears, no error is shown and nothing is logged.
 *
 * These are the only confirmation and notification path a `.web.tsx` file may
 * use. Do not import Alert into a web-only screen.
 */

/** Blocking confirm. Returns false when no dialog is available, so a
 *  destructive action fails closed rather than proceeding unconfirmed. */
export function confirmAction(title: string, message: string): boolean {
  if (typeof window === 'undefined' || typeof window.confirm !== 'function') return false;
  return window.confirm(`${title}\n\n${message}`);
}

/** Blocking notice. Silent when no dialog is available. */
export function notify(title: string, message?: string): void {
  if (typeof window === 'undefined' || typeof window.alert !== 'function') return;
  window.alert(message ? `${title}\n\n${message}` : title);
}
