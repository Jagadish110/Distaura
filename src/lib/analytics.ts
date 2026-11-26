// Marketing and conversion events for GA4 and the Meta Pixel. Each call is a no-op
// when that tool is not configured, so forms never depend on analytics loading.
// Never send a visitor's name, email, phone or message in event parameters.

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

// GA4 and Pixel IDs are public (every visitor's browser receives them), so the live ones
// are the production defaults. The environment variables override them.
const gaId =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ||
  (process.env.NODE_ENV === 'production' ? 'G-BV766VDZ3E' : '');

export const GA_ID = /^G-[A-Z0-9]+$/.test(gaId) ? gaId : undefined;

const pixelId =
  process.env.NEXT_PUBLIC_META_PIXEL_ID ||
  (process.env.NODE_ENV === 'production' ? '1687486786351842' : '');

export const META_PIXEL_ID = /^\d{5,20}$/.test(pixelId) ? pixelId : undefined;

export type LeadForm = 'home_contact' | 'contact_page' | 'request_quote' | 'supplier_partner';

/** A successful enquiry submission: GA4 `generate_lead`, Meta `Lead`. */
export function trackLead(form: LeadForm, leadType: 'business' | 'supplier', product?: string) {
  window.gtag?.('event', 'generate_lead', { form_name: form, lead_type: leadType, product: product || undefined });
  window.fbq?.('track', 'Lead', { content_name: form, content_category: leadType });
}

export type ContactMethod = 'whatsapp' | 'phone' | 'email';

/** A click on a WhatsApp, phone or email link: GA4 `<method>_click`, Meta `Contact`. */
export function trackContact(method: ContactMethod, label?: string) {
  window.gtag?.('event', `${method}_click`, { link_text: label?.slice(0, 100), page_path: window.location.pathname });
  window.fbq?.('track', 'Contact', { content_name: method });
}
