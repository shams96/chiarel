import { productHref } from "@/lib/products";
export const SITE_URL = "https://chiarel.com";

/** Sitemap lastmod. Bump when page content materially changes; never "now". */
export const CONTENT_LAST_MODIFIED = "2026-12-27";
/** Pre-order only until launch: structured data must not claim stock. */
const PRE_ORDER = "https://schema.org/PreOrder";
export const SITE_NAME = "CHIAREL™";

// General inquiries — follows the same @chiarel.com convention already used
// for press@chiarel.com in app/press/page.tsx. Make sure this inbox is
// actually set up to receive mail (forwarding or a real mailbox) before relying on it.
export const CONTACT_EMAIL = "hello@chiarel.com";
export const ORDERS_EMAIL = "orders@chiarel.com";
export const PRESS_EMAIL = "press@chiarel.com";

// Grazia Savoriti's independent, third-party bio — published by Natural You
// Srl (CHIAREL's manufacturing partner) on their own site, not CHIAREL's.
// This is the external verifying link for author/formulator attribution.
export const FORMULATOR_EXTERNAL_URL = "https://www.naturalyou.it/about-us-detail/";

// Bump this when homepage content materially changes — feeds dateModified
// in webPageJsonLd and the visible "content last reviewed" line, both of
// which are freshness signals AI systems weight for citation. Full ISO 8601
// datetimes, not bare dates — some crawlers only recognize the full form.
export const HOMEPAGE_LAST_UPDATED = "2026-10-25T00:00:00Z";
// The site's actual launch date (first substantive build commit) — used as
// datePublished, distinct from the dateModified value above.
export const HOMEPAGE_PUBLISHED = "2026-08-07T00:00:00Z";
// Display-friendly versions of the two dates above, for visible on-page text.
export const HOMEPAGE_LAST_UPDATED_DISPLAY = "October 25, 2026";
export const HOMEPAGE_PUBLISHED_DISPLAY = "August 7, 2026";

// Public profiles that confirm CHIAREL is the same entity (social, directory
// listings). Left empty until the owner supplies real, live profile URLs; the
// schema only emits sameAs once there is at least one. Never add a guessed URL.
export const SAME_AS: string[] = [];

// Public business phone and postal address for the Organization node. Empty
// until the owner publishes them; the fields are omitted rather than guessed.
export const BUSINESS_PHONE = "";
type BusinessAddress = {
  streetAddress: string;
  addressLocality: string;
  addressRegion?: string;
  postalCode: string;
  addressCountry: string;
};
export const BUSINESS_ADDRESS = null as BusinessAddress | null;

export const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "CHIAREL",
  legalName: "1HubSolutions, LLC",
  url: SITE_URL,
  logo: `${SITE_URL}/icon-512.png`,
  description:
    "CHIAREL™ — The House of Clarity™. Advancing Cellular Clarity™. Formulated in Isola del Liri, Italy, with Natural You Srl.",
  slogan: "The House of Clarity™",
  foundingLocation: {
    "@type": "Place",
    name: "Isola del Liri, Italy",
  },
  contactPoint: {
    "@type": "ContactPoint",
    email: CONTACT_EMAIL,
    contactType: "customer service",
    ...(BUSINESS_PHONE ? { telephone: BUSINESS_PHONE } : {}),
  },
  ...(BUSINESS_PHONE ? { telephone: BUSINESS_PHONE } : {}),
  ...(BUSINESS_ADDRESS ? { address: { "@type": "PostalAddress", ...BUSINESS_ADDRESS } } : {}),
  ...(SAME_AS.length ? { sameAs: SAME_AS } : {}),
};

export const formulatorJsonLd = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "Grazia Savoriti",
  jobTitle: "Pharmacist · Cosmetic & Nutraceutical Research",
  worksFor: { "@type": "Organization", name: "CHIAREL" },
  url: `${SITE_URL}/house`,
  sameAs: [FORMULATOR_EXTERNAL_URL],
};

export function webPageJsonLd(opts: {
  url: string;
  name: string;
  description: string;
  dateModified?: string;
  datePublished?: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    url: opts.url,
    name: opts.name,
    description: opts.description,
    datePublished: opts.datePublished ?? HOMEPAGE_PUBLISHED,
    dateModified: opts.dateModified ?? HOMEPAGE_LAST_UPDATED,
    author: {
      "@type": "Person",
      name: "Grazia Savoriti",
      url: `${SITE_URL}/house`,
      sameAs: [FORMULATOR_EXTERNAL_URL],
      jobTitle: "Pharmacist · Cosmetic & Nutraceutical Research",
    },
    publisher: { "@type": "Organization", name: "CHIAREL" },
  };
}

// Describes the on-page "The Ingredients Behind the Formulas" editorial section as
// an Article, distinct from the WebPage schema for the page as a whole —
// some crawlers specifically look for Article/BlogPosting to credit
// datePublished/author signals rather than reading them off WebPage.
export const researchArticleJsonLd = {
  "@context": "https://schema.org",
  "@type": "Article",
  headline: "CHIAREL Formulation Science: The Ingredients Behind the Formulas",
  description:
    "The key ingredients behind CHIAREL's formulas, and what each is there for: peptides, niacinamide, hyaluronic acid, ceramides, bakuchiol and caffeine.",
  datePublished: HOMEPAGE_PUBLISHED,
  dateModified: HOMEPAGE_LAST_UPDATED,
  author: {
    "@type": "Person",
    name: "Grazia Savoriti",
    url: `${SITE_URL}/house`,
    sameAs: [FORMULATOR_EXTERNAL_URL],
    jobTitle: "Pharmacist · Cosmetic & Nutraceutical Research",
  },
  publisher: { "@type": "Organization", name: "CHIAREL", url: SITE_URL },
  mainEntityOfPage: SITE_URL,
};

// Mirrors the visible numbered AM/PM steps on the homepage's five-product
// ritual section exactly — schema must match on-page content, not add
// structure the page doesn't actually show.
export function howToJsonLd(opts: {
  name: string;
  description: string;
  totalTime?: string;
  steps: { name: string; text: string; url?: string }[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: opts.name,
    description: opts.description,
    ...(opts.totalTime ? { totalTime: opts.totalTime } : {}),
    step: opts.steps.map((s) => ({
      "@type": "HowToStep",
      name: s.name,
      text: s.text,
      ...(s.url ? { url: s.url } : {}),
    })),
  };
}

export function faqJsonLd(faqs: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.answer,
      },
    })),
  };
}

export function offerCatalogJsonLd(
  products: {
    slug: string;
    name: string;
    price: { oneTime: number };
  }[]
) {
  return {
    "@context": "https://schema.org",
    "@type": "OfferCatalog",
    name: "CHIAREL Products",
    itemListElement: products.map((p) => ({
      "@type": "Offer",
      name: p.name,
      url: `${SITE_URL}${productHref(p.slug)}`,
      priceCurrency: "USD",
      price: p.price.oneTime,
      itemCondition: "https://schema.org/NewCondition",
      availability: PRE_ORDER,
      areaServed: "US",
      seller: { "@type": "Organization", name: "CHIAREL", url: SITE_URL },
      itemOffered: { "@type": "Product", name: p.name },
    })),
  };
}

/** Products with priced Offers, for pages that show prices (the homepage). */
export function productListJsonLd(
  products: { slug: string; name: string; descriptor: string; price: { oneTime: number } }[]
) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "CHIAREL products",
    itemListElement: products.map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "Product",
        name: p.name,
        description: p.descriptor,
        url: `${SITE_URL}${productHref(p.slug)}`,
        brand: { "@type": "Brand", name: "CHIAREL" },
        offers: {
          "@type": "Offer",
          url: `${SITE_URL}${productHref(p.slug)}`,
          priceCurrency: "USD",
          price: p.price.oneTime,
          availability: PRE_ORDER,
          itemCondition: "https://schema.org/NewCondition",
        },
      },
    })),
  };
}

/** Home -> Shop -> Product Name, etc. Every crumb's item is an absolute URL. */
export function breadcrumbJsonLd(crumbs: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: `${SITE_URL}${c.path}`,
    })),
  };
}

// Search results truncate around 60 characters; the root layout appends
// " — CHIAREL™" (11 chars), so name + descriptor must fit in what remains or
// the descriptor is dropped rather than cut mid-word.
const TITLE_SUFFIX_LENGTH = " — CHIAREL™".length;
const TITLE_BUDGET = 60;

export function productPageTitle(name: string, descriptor: string): string {
  const full = `${name} — ${descriptor}`;
  return full.length + TITLE_SUFFIX_LENGTH <= TITLE_BUDGET ? full : name;
}

export function productJsonLd(p: {
  name: string;
  sku: string;
  descriptor: string;
  blurb: string;
  image: string;
  slug: string;
  price: { oneTime: number };
  color: { name: string };
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    sku: p.sku,
    url: `${SITE_URL}${productHref(p.slug)}`,
    description: p.blurb,
    image: `${SITE_URL}${p.image}`,
    brand: { "@type": "Brand", name: "CHIAREL" },
    color: p.color.name,
    offers: {
      "@type": "Offer",
      url: `${SITE_URL}${productHref(p.slug)}`,
      priceCurrency: "USD",
      price: p.price.oneTime,
      itemCondition: "https://schema.org/NewCondition",
      availability: PRE_ORDER,
    },
  };
}

/** Journal article: headline, summary and a per-article social image. */
export function articleJsonLd(a: { headline: string; description: string; path: string; image?: string }) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: a.headline,
    description: a.description,
    mainEntityOfPage: `${SITE_URL}${a.path}`,
    ...(a.image ? { image: `${SITE_URL}${a.image}` } : {}),
    author: { "@type": "Organization", name: "CHIAREL", url: SITE_URL },
    publisher: { "@type": "Organization", name: "CHIAREL", url: SITE_URL },
  };
}
