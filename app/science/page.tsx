import Link from "next/link";
import { productHref } from "@/lib/products";
import PageHead from "@/components/layout/PageHead";
import Container from "@/components/layout/Container";
import JsonLd from "@/components/JsonLd";
import { breadcrumbJsonLd } from "@/lib/seo";

export const metadata = {
  title: "The Science",
  description:
    "Screens, dry indoor air and too little sleep: skin shows the load of a working day first. Each CHIAREL™ formulation answers one part of it, and this page says what each ingredient is there to do.",
  alternates: { canonical: "/science" },
};

const entries = [
  {
    name: "Clarity Essence",
    slug: "chiarel-essence",
    answers: "The look of fine lines and loss of firmness",
    science:
      "Peptides with niacinamide and hyaluronic acid, for the look of smoother, firmer-looking skin.",
  },
  {
    name: "Clarity Day Crème",
    slug: "terra-radiance-creme",
    answers: "Dry, uncomfortable skin through the working day",
    science:
      "Ceramides with cholesterol and squalane, for the look and feel of comfortable, hydrated skin. Niacinamide for the look of an even, healthy surface.",
  },
  {
    name: "Clarity Night Crème",
    slug: "recovery-masque",
    answers: "Texture that shows after a long day",
    science:
      "Bakuchiol with peptides and niacinamide, for the look of smoother texture overnight.",
  },
  {
    name: "Clarity Neck & Décolleté Crème",
    slug: "n1-neck-decollete",
    answers: "Crepey texture on the neck and chest",
    science:
      "Ceramides with cholesterol and squalane, for the look of smoother, more hydrated skin on the neck and chest.",
  },
  {
    name: "Clarity Eye Contour Concentrate",
    slug: "eye-contour-concentrate",
    answers: "Tired-looking eyes",
    science:
      "Caffeine and peptides, for the look of less puffiness and dark circles. Hyaluronic acid for hydration, and light-reflecting mica for a brighter look to the eye area.",
  },
];

export default function SciencePage() {
  return (
    <>
<JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "The Science", path: "/science" }])} />
      <PageHead eyebrow="The House of Clarity™" lines={["The Science"]}>
        <p>
          Screens, dry indoor air, early starts and too little sleep: skin
          shows the load of a working day first. We call it Modern Biological
          Stress™. Each CHIAREL formulation answers one part of it, and this
          page says what each ingredient is there to do.
        </p>
        <p>
          The ingredients named on this site are those in the formulas as made.
          Clarity Essence is oil-free; the crèmes are lipid-based, built on
          ceramides, cholesterol and squalane. All five are finished with rose
          water.
        </p>
      </PageHead>

      <Container className="pb-section pt-6">
      <div className="grid-12">
      <div className="col-span-full lg:col-span-8 lg:col-start-5 lg:row-start-1">
      <div className="space-y-8">
        {entries.map((e) => (
          <div key={e.slug} className="sc-reveal border-t border-champagne pt-6">
            <h2 className="font-serif text-h3 text-ochre">{e.name}</h2>
            <p className="mt-1 text-eyebrow uppercase text-ink">
              {e.answers}
            </p>
            <p className="mt-2 max-w-[60ch] text-base text-ink md:text-[1.0625rem]">{e.science}</p>
            <Link
              href={productHref(e.slug)}
              className="mt-3 inline-block border-b border-ochre pb-0.5 text-eyebrow uppercase text-ochre"
            >
              See the formulation →
            </Link>
          </div>
        ))}
      </div>
      </div>

      {/* Left band: the related-reading links stay in view beside the list at lg. */}
      <div className="col-span-full mt-14 flex flex-wrap gap-6 border-t border-ink/10 pt-8 text-eyebrow uppercase lg:sticky lg:top-24 lg:col-span-3 lg:col-start-1 lg:row-start-1 lg:mt-0 lg:flex-col lg:gap-4 lg:self-start lg:border-t-0 lg:pt-0">
        <Link href="/science/barrier-resilience" className="border-b border-ochre pb-0.5 text-ochre">
          Barrier Resilience →
        </Link>
        <Link href="/science/lasting-hydration" className="border-b border-ochre pb-0.5 text-ochre">
          Lasting Hydration →
        </Link>
        <Link href="/science/application" className="border-b border-ink/30 pb-0.5 text-ink">
          Application Guide
        </Link>
        <Link href="/science/bifida-ferment-lysate" className="border-b border-ink/30 pb-0.5 text-ink">
          Bifida Ferment Lysate
        </Link>
      </div>
      </div>
      </Container>
    </>
  );
}
