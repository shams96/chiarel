import type { Metadata } from "next";
import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import { breadcrumbJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Bifida Ferment Lysate, Explained",
  description:
    "What Bifida Ferment Lysate is and where CHIAREL uses it: Clarity Essence, Clarity Day Crème, Clarity Neck & Décolleté Crème and Clarity Eye Contour Concentrate. A transparent, third-person explainer.",
  alternates: { canonical: "/science/bifida-ferment-lysate" },
};

const faqs = [
  {
    q: "What is Bifida Ferment Lysate?",
    a: "Bifida Ferment Lysate is a postbiotic: the lysate of fermented Bifidobacterium species. It is an established ingredient used across cosmetic formulation, not a CHIAREL-exclusive ingredient.",
  },
  {
    q: "What does a postbiotic do for skin?",
    a: "In our formulas the lysate sits alongside ceramides, niacinamide and hyaluronic acid, chosen for the look and feel of a comfortable, even surface.",
  },
  {
    q: "Is this different from a probiotic?",
    a: "Yes. A probiotic is a live microorganism; a postbiotic like a ferment lysate is the (non-living) byproduct of fermentation, often better suited to shelf-stable formulation.",
  },
  {
    q: "Which CHIAREL products contain it?",
    a: "Clarity Essence, Clarity Day Crème, Clarity Neck & Décolleté Crème and Clarity Eye Contour Concentrate. It is not in Clarity Night Crème.",
  },
];

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

export default function BifidaPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-margin py-16">
<JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "The Science", path: "/science" }, { name: "Bifida Ferment Lysate", path: "/science/bifida-ferment-lysate" }])} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <Link href="/science" className="text-[12px] text-ink hover:text-ochre">
        ← The Science
      </Link>
      <h1 className="mt-2 font-serif text-h1 leading-tight">
        Bifida Ferment Lysate, Explained
      </h1>
      <p className="mt-5 max-w-none text-base leading-[1.65] text-ink md:text-[1.0625rem]">
        A postbiotic ingredient, explained here in the third person as an
        educational reference.
      </p>

      <section className="mt-16 space-y-16">
        <div className="sc-reveal border-t border-champagne pt-6">
          <h2 className="font-serif text-h3 text-ochre">What it is</h2>
          <p className="mt-2 max-w-none text-base leading-[1.65] text-ink md:text-[1.0625rem]">
            A postbiotic lysate derived from fermented Bifidobacterium.
            Widely used across cosmetic formulation.
          </p>
        </div>
        <div className="sc-reveal border-t border-champagne pt-6">
          <h2 className="font-serif text-h3 text-ochre">How it works</h2>
          <p className="mt-2 max-w-none text-base leading-[1.65] text-ink md:text-[1.0625rem]">
            Used here for the look and feel of a comfortable surface.
          </p>
        </div>
        <div className="sc-reveal border-t border-champagne pt-6">
          <h2 className="font-serif text-h3 text-ochre">Associated outcomes</h2>
          <ul className="mt-2 max-w-none list-disc space-y-1 pl-5 text-base leading-[1.65] text-ink md:text-[1.0625rem]">
            <li>Skin that feels comfortable and balanced</li>
            <li>The look of a healthy, even surface</li>
          </ul>
        </div>
        <div className="sc-reveal border-t border-ochre pt-6">
          <h2 className="font-serif text-h3 text-ochre">How CHIAREL formulates with it</h2>
          <p className="mt-2 max-w-none text-base leading-[1.65] text-ink md:text-[1.0625rem]">
            Found in four products: Clarity Essence, Clarity Day Crème,
            Clarity Neck &amp; Décolleté Crème and Clarity Eye Contour
            Concentrate, alongside the ingredients that define each one. It is
            not in Clarity Night Crème. See{" "}
            <Link href="/science" className="border-b border-ochre text-ochre">
              The Science
            </Link>{" "}
            for what each formulation answers.
          </p>
        </div>
      </section>

      <p className="mt-14 max-w-2xl text-[12px] leading-relaxed text-ink">
        Bifida Ferment Lysate is an ingredient name, not a CHIAREL
        trademark. This page is an educational reference and is not a
        guarantee of individual results.
      </p>

      <div className="mt-8 flex flex-wrap gap-6 border-t border-ink/10 pt-8 text-eyebrow uppercase">
        <Link href="/shop/clarity-essence" className="border-b border-ink/30 pb-0.5 text-ink">
          Shop Clarity Essence
        </Link>
      </div>
    </div>
  );
}
