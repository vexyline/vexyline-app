/**
 * All brand strings come from env vars.
 * To rebrand: edit .env only, zero code changes.
 */
export const APP_NAME = process.env.EXPO_PUBLIC_APP_NAME || 'Vexyline';
// Round 83: what it is — people and assistants working together (translation is one part of it).
export const APP_TAGLINE = process.env.EXPO_PUBLIC_APP_TAGLINE || 'People and AI assistants, working together.';
/** Round 140: the default tagline is translated; a build's own (EXPO_PUBLIC_APP_TAGLINE) is shown as written. */
export const TAGLINE_IS_OWN = !!process.env.EXPO_PUBLIC_APP_TAGLINE;
export const BRAND_ASSISTANT_NAME = process.env.EXPO_PUBLIC_BRAND_ASSISTANT_NAME || 'Vexy';
export const BRAND_ASSISTANT_DESC = process.env.EXPO_PUBLIC_BRAND_ASSISTANT_DESC || 'Your universal AI companion';
