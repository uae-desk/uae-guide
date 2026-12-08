/* ------------------------------------------------------------------
   Moonwake — single place to change payment settings.
   Replace the two strings below with your Polar.sh links and the
   site starts selling. Nothing else needs to be touched.
   ------------------------------------------------------------------ */
window.MOONWAKE_CONFIG = {
  // 1) Polar checkout link for the $4.99 report.
  //    Paste it exactly as Polar gives it, e.g. "https://buy.polar.sh/polar_cl_XXXXXXXX"
  POLAR_CHECKOUT_URL: "REPLACE_WITH_POLAR_CHECKOUT_URL",

  // 2) Where a buyer can find their purchase again (Polar customer portal).
  //    e.g. "https://polar.sh/<your-org-slug>/portal"
  POLAR_PORTAL_URL: "REPLACE_WITH_POLAR_PORTAL_URL",

  // Product details shown on the page.
  PRICE: "$4.99",
  PRICE_NOTE: "one-time · lifetime access",
  PRODUCT_NAME: "The Full Reading — 2026 Birth Chart, Soulmate & Wealth Report",

  // Set to true only for local testing, never on the live site.
  DEV_ALLOW_FAKE_UNLOCK: false
};
