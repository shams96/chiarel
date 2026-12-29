import type { Metadata } from "next";
import JsonLd from "@/components/JsonLd";
import { breadcrumbJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Skin Assessment",
  description:
    "Eight short questions about your skin and your day, then the CHIAREL formulations that fit your morning and evening ritual.",
  alternates: { canonical: "/assessment" },
};

export default function AssessmentLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Skin Assessment", path: "/assessment" }])} />
      {children}
    </>
  );
}
