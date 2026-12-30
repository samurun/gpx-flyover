declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

/** Queued for Google Tag Manager; nothing is sent where it is not loaded. */
export function track(event: string) {
  (window.dataLayer ??= []).push({ event });
}
