import type { Metadata } from "next";
import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import { breadcrumbJsonLd, articleJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Three Skins, One House: The CHIAREL Origin Story",
  description:
    "Why CHIAREL exists: one household, three different skin types, and no formulation house precise enough to serve all three.",
  alternates: { canonical: "/journal/three-skins-one-house" },
  openGraph: { images: [{ url: "/assets/editorial/og-isola-bridge.jpg", width: 1200, height: 630 }] },
};

export default function ThreeSkinsPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-margin py-16">
<JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Journal", path: "/journal" }, { name: "Three Skins, One House", path: "/journal/three-skins-one-house" }])} />
<JsonLd data={articleJsonLd({ headline: "Three Skins, One House: The CHIAREL Origin Story", description: "Why CHIAREL exists: one household, three different skin types, and no formulation house precise enough to serve all three.", path: "/journal/three-skins-one-house", image: "/assets/editorial/og-isola-bridge.jpg" })} />
      <Link href="/journal" className="text-[12px] text-ink hover:text-ochre">
        ← Journal
      </Link>
      <h1 className="mt-2 font-serif text-h1 leading-tight">
        Three Skins, One House
      </h1>
      <p className="mt-4 text-[13px] text-ink">The CHIAREL Origin Story</p>

      <div className="mt-10 space-y-6 text-base leading-[1.65] text-ink md:text-[1.0625rem] [&>p]:max-w-none">
        <p>
          The question started at a kitchen table, not a lab: one household,
          three different skin types, reactive, combination, mature, and a
          bathroom cabinet that couldn&rsquo;t keep up with any of them.
          Every formula on the market seemed built for one skin and merely
          tolerated by the other two.
        </p>
        <p>
          That question needed a real answer, not a home remedy. It led to
          Isola del Liri, Italy, and to a partnership with Natural You Srl,
          each formulation developed by the House of CHIAREL as a team effort,
          with CHIAREL&rsquo;s pharmacist, Grazia Savoriti, rather than adapted from someone
          else&rsquo;s default.
        </p>
        <p>
          The premise was never <em>who might like this</em>. It was harder
          than that: why does an entire category still ask everyone to
          trust the same formula? Skin is not one thing, a house built to
          serve it shouldn&rsquo;t pretend otherwise.
        </p>
        <p>
          That premise is the working method the House still holds: start with the
          biology in front of you, formulate it properly, and name the
          ingredients that matter.
        </p>
      </div>

      <div className="mt-14 border-t border-ink/10 pt-8">
        <Link
          href="/house"
          className="border-b border-ochre pb-0.5 text-eyebrow uppercase text-ochre"
        >
          See who makes CHIAREL
        </Link>
      </div>
    </div>
  );
}
