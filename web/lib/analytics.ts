// Analytics helper for Google Tag Manager and Meta Pixel
declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    fbq?: (...args: unknown[]) => void;
  }
}

export function trackEvent(event: string, params?: Record<string, unknown>) {
  if (typeof window === 'undefined') return;

  // Google Tag Manager dataLayer
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event, ...params });

  // Meta Pixel events
  if (typeof window.fbq === 'function') {
    switch (event) {
      case 'register_shop':
        window.fbq('track', 'Lead', params);
        break;
      case 'sign_up':
        window.fbq('track', 'CompleteRegistration', params);
        break;
      case 'contact_form_submit':
        window.fbq('track', 'Contact', params);
        break;
      case 'login':
        window.fbq('trackCustom', 'Login', params);
        break;
      case 'call_click':
      case 'whatsapp_click':
        window.fbq('trackCustom', event, params);
        break;
      default:
        window.fbq('trackCustom', event, params);
        break;
    }
  }
}
