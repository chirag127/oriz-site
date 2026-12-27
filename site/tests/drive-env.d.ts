// Minimal Astro public environment shape for the isolated Drive/prefs type check.
interface ImportMeta {
  readonly env: { readonly PUBLIC_GOOGLE_CLIENT_ID?: string };
}
