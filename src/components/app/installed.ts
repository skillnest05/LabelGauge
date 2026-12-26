/** True in the installed app, and false in a browser tab. */
export const isInstalledApp = () =>
  matchMedia('(display-mode: standalone)').matches ||
  // Older iPhones say it in their own way.
  ('standalone' in navigator && navigator.standalone === true);

/** Chrome and Edge give this to a page that can be installed. TypeScript does not know it. */
export interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    installPrompt?: InstallPrompt | undefined;
  }
}

/**
 * Runs before anything else on the page, because the browser gives the prompt only once and may do
 * so before the rest has loaded.
 */
export const KEEP_INSTALL_PROMPT =
  "addEventListener('beforeinstallprompt',e=>{e.preventDefault();window.installPrompt=e})";
