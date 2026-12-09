/* ------------------------------------------------------------------
   Moonwake — single place to change payment settings.
   Add the Gumroad checkout link below and the site starts selling.
   Nothing else needs to be touched.
   ------------------------------------------------------------------ */
window.MOONWAKE_CONFIG = {
  // 1) Gumroad checkout link for the $4.99 report.
  //    Paste it exactly as Gumroad gives it, e.g. "https://uaedesk.gumroad.com/l/moonwake"
  //    While it is empty the unlock button says that checkout opens shortly.
  CHECKOUT_URL: "",

  // 2) Where a buyer can find their purchase again (Gumroad library).
  LIBRARY_URL: "https://gumroad.com/library",

  // Product details shown on the page.
  PRICE: "$4.99",
  PRICE_NOTE: "one-time · lifetime access",
  PRODUCT_NAME: "The Full Reading — 2026 Birth Chart, Soulmate & Wealth Report",

  // Set to true only for local testing, never on the live site.
  DEV_ALLOW_FAKE_UNLOCK: false
};
