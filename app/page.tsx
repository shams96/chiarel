import type { Metadata } from "next";
import { products, isPurchasable, productHref } from "@/lib/products";
import HeroIntro from "@/components/HeroIntro";
import EmailSignup from "@/components/EmailSignup";
import HomeHero from "@/components/home/HomeHero";
import HomeIconProduct from "@/components/home/HomeIconProduct";
import HomeRitual from "@/components/home/HomeRitual";
import HomeFitGuidance from "@/components/home/HomeFitGuidance";
import HomeFaceBeyond from "@/components/home/HomeFaceBeyond";
import HomeObservations from "@/components/home/HomeObservations";
import HomeIntro from "@/components/home/HomeIntro";
import HomeJournal from "@/components/home/HomeJournal";
import HomeItaly from "@/components/home/HomeItaly";
import HomeFormulator from "@/components/home/HomeFormulator";
import HomeProof from "@/components/home/HomeProof";
import HomeFormulationRecord from "@/components/home/HomeFormulationRecord";
import HomeFaq from "@/components/home/HomeFaq";
import { HomePhilosophy } from "@/components/home/HomeClosing";
import {
  faqJsonLd,
  offerCatalogJsonLd,
  productListJsonLd,
  webPageJsonLd,
  researchArticleJsonLd,
  howToJsonLd,
  SITE_URL,
  SITE_NAME,
  HOMEPAGE_LAST_UPDATED,
  HOMEPAGE_PUBLISHED,
  FORMULATOR_EXTERNAL_URL,
} from "@/lib/seo";

// Homepage-specific authorship metadata — see prior comment history for why
// this is repeated rather than inherited from layout.tsx. Title/description
// now lead with CHIAREL Essence and the ritual (owner decision, 2026-10-14);
// N1 is the featured new product further down the page.
export const metadata: Metadata = {
  description:
    "CHIAREL™ begins with the face and continues to the neck and décolleté. Five formulations, made fresh to order in Isola del Liri, Italy.",
  authors: [{ name: "Grazia Savoriti", url: FORMULATOR_EXTERNAL_URL }],
  openGraph: {
    type: "article",
    siteName: SITE_NAME,
    title: `${SITE_NAME} — The Ritual, Formulated in Isola del Liri`,
    description:
      "A five-product morning and evening skincare ritual built around Clarity Essence, made fresh to order in Isola del Liri, Italy. Key ingredients named across our product pages.",
    url: SITE_URL,
    images: [{ url: "/assets/editorial/og-n1-hands.jpg", width: 1200, height: 630 }],
    publishedTime: HOMEPAGE_PUBLISHED,
    modifiedTime: HOMEPAGE_LAST_UPDATED,
    authors: [FORMULATOR_EXTERNAL_URL],
  },
};

// FAQ pricing answer reworded: the prior version hardcoded specific dollar
// figures and called the Ritual Set "five-step" — both go stale under the
// four-product restructuring (N1 has no price yet, and "five-step"/"six-
// product" language is retired sitewide per
// CHIAREL_FOUR_PRODUCT_IMPLEMENTATION_PLAN.md). Uses the brief's own "see
// individual product pages" fallback rather than inventing new numbers.
const faqs = [
  {
    question: "How much does CHIAREL cost?",
    answer:
      "Pricing varies by product and by whether you choose a quarterly reorder (recurring, every 90 days, at a discounted rate) or a one-time purchase. See each product's page for its current price.",
  },
  {
    question: "What is CHIAREL made of?",
    answer:
      "Each product page names its key ingredients. Clarity Essence pairs peptides with niacinamide and hyaluronic acid; Clarity Day Crème carries ceramides, cholesterol and squalane; Clarity Night Crème is built around bakuchiol, peptides and niacinamide; Clarity Neck & Décolleté Crème pairs ceramides with cholesterol and squalane; Clarity Eye Contour Concentrate combines caffeine, peptides and hyaluronic acid.",
  },
  {
    question: "Who formulates CHIAREL?",
    answer:
      "Every CHIAREL formulation is developed by the House of CHIAREL as a team effort. The team includes Grazia Savoriti, a pharmacist specialising in cosmetic and nutraceutical research. Its work runs from Clarity Essence's peptides to Clarity Day Crème's ceramides. Each batch is then produced fresh, to order, in Isola del Liri, Italy, never manufactured in bulk ahead of demand.",
  },
  {
    question: "Where can I buy CHIAREL?",
    answer:
      "CHIAREL is sold only at chiarel.com. It is not available in retail stores, department stores, or through third-party marketplaces or resellers. Buying direct means each order is made fresh in Isola del Liri, Italy and shipped straight to you, with no retail markup layers. It also keeps pricing and formulation fully in-house.",
  },
  {
    question: "How does the CHIAREL quarterly reorder work?",
    answer:
      "Choosing the quarterly reorder sets a recurring delivery every 90 days at a discounted rate. Every product is also available as a one-time purchase at full price, with no reorder required. The first renewal is charged 90 days after your first delivery ships, and we email you before each one. You can cancel any time from your account, and a cancellation before a renewal is charged stops it. To pause or skip a reorder, email orders@chiarel.com.",
  },
  {
    question: "Where is CHIAREL made?",
    answer:
      "CHIAREL formulas are produced in Isola del Liri, Italy, with manufacturing partner Natural You Srl. Formulation uses water drawn where the Liri meets the Fibreno, a river fed entirely by limestone karst springs, with no surface tributaries of its own. Formulation happens on-site, so every CHIAREL batch is produced fresh, to order, never held in standing inventory.",
  },
  {
    question: "What is the CHIAREL ritual?",
    answer:
      "Five products, two moments in the day. Mornings pair Clarity Essence with Clarity Day Crème, followed by SPF. Evenings run lightest texture first: Clarity Essence, Clarity Eye Contour Concentrate (made for the evening, and it may be used morning or night), Clarity Night Crème, then Clarity Neck & Décolleté Crème.",
  },
];

// Mirrors the visible "Step 1 → Step 2 [→ Step 3]" AM/PM copy in the
// ritual section (components/home/HomeRitual.tsx) exactly — do not drift the two out of
// sync if that section's copy changes.
const amRitualHowTo = howToJsonLd({
  name: "CHIAREL Morning Ritual",
  description:
    "The CHIAREL morning routine: Clarity Essence followed by Clarity Day Crème.",
  steps: [
    { name: "Clarity Essence", text: "Apply Clarity Essence, for fine lines and firmness." },
    { name: "Clarity Day Crème", text: "Follow with Clarity Day Crème, for dry skin under daily stress, then SPF." },
  ],
});
const pmRitualHowTo = howToJsonLd({
  name: "CHIAREL Evening Ritual",
  description:
    "The CHIAREL evening routine, lightest texture first: Clarity Essence, Clarity Eye Contour Concentrate, Clarity Night Crème, then Clarity Neck & Décolleté Crème.",
  steps: [
    { name: "Clarity Essence", text: "Apply Clarity Essence." },
    { name: "Clarity Eye Contour Concentrate", text: "Follow with Clarity Eye Contour Concentrate, for puffiness, dark circles and fine lines. Made for the evening, and it may be used morning or night." },
    { name: "Clarity Night Crème", text: "Follow with Clarity Night Crème, for smoother-looking texture." },
    { name: "Clarity Neck & Décolleté Crème", text: "Finish with Clarity Neck & Décolleté Crème, for crepey-looking skin on the neck and chest." },
  ],
});

export default function Home() {
  return (
    <>
      <HeroIntro />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(faqs)) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            webPageJsonLd({
              url: SITE_URL,
              name: "CHIAREL™ — The Ritual, Formulated in Isola del Liri",
              description:
                "CHIAREL's focused morning and evening ritual, five products, two moments in the day, built around Clarity Essence. Skincare formulated in Isola del Liri, Italy, with key ingredients named across our product pages.",
            })
          ),
        }}
      />
      {/* Only priced products get an Offer — N1 has no owner-approved price
          yet, so it's excluded here rather than publishing an inaccurate
          Offer. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(offerCatalogJsonLd(products.filter(isPurchasable))),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(productListJsonLd(products.filter(isPurchasable))),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(researchArticleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(amRitualHowTo) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(pmRitualHowTo) }}
      />

      {/* Order follows the owner brief (2026-10-31): hero, philosophy, rituals,
          product discovery, science, Made in Italy, formulator, house,
          journal, then FAQ and final CTA. Section 07 (clinical observations) is
          a visible placeholder until Grazia Savoriti supplies the content. */}
      <HomeHero />
      <HomeIntro />
      <HomeRitual />
      <HomeFaceBeyond />
      <HomeIconProduct
        src="/assets/products/clarity-day-creme-editorial-v2.jpg"
        alt="A woman holding Clarity Day Crème against the Capri coastline"
        kicker="The Icon Product"
        headline="The daily crème of the morning ritual."
        body="Clarity Day Crème: the moisturising step of the AM ritual, finished in Italian light."
        href={productHref("terra-radiance-creme")}
        cta="Shop Clarity Day Crème"
      />
      <HomeFitGuidance />
      <HomeProof />
      <HomeFormulationRecord />
      <HomeObservations />
      <HomeItaly />
      <HomeFormulator />
      <HomePhilosophy />
      <HomeJournal />
      <HomeFaq faqs={faqs} />
      {/* No closing product block: the hero already carries "See the two-step morning ritual" and the
          Essence price, and the order flow runs /ritual -> /shop -> product -> bag. The
          authorship line closes HomeFaq, so nothing sits alone above the footer. The
          signup wrapper is only rendered when the signup is on: EmailSignup returns
          null otherwise, and an empty wrapper left a 40px blank gap above the footer. */}
      {process.env.NEXT_PUBLIC_EMAIL_SIGNUP === "on" && (
        <div className="mx-auto max-w-xl px-6 pb-10">
          <EmailSignup source="home" />
        </div>
      )}
    </>
  );
}
