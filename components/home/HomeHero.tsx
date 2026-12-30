import Link from "next/link";
import ResponsiveImage from "@/components/ResponsiveImage";
import Container from "@/components/layout/Container";
import Grid from "@/components/layout/Grid";
import { perDayPrice, reorderPrice, REORDER_DAYS } from "@/lib/pricing";
import { getProductOrThrow, isPurchasable } from "@/lib/products";

// Section 01, Hero: a situation line is the h1, set as a poster (big / small /
// big on a visible column grid, each word in a hairline band), then the one
// primary action, the price line and the approved supporting copy. The Clarity
// Essence scene is the large plate at the right: the jar on a mirror, in a
// hard-edged frame on a deep Red Ochre block. Cloud ground, 12-column grid.
//
// Situation first (owner copy brief, 2026-11-24): the h1 and the line under it
// name the moment skin carries the day (screens, dry indoor air, too little
// sleep, by mid-afternoon), then the two-step morning ritual answers it. The
// mission line (Advancing Cellular Clarity) is the h2 in HomeIntro just below,
// as supporting copy. Names conditions and sensations, never a structural
// outcome. Spec and plan: claudedocs/specs/luxury-experience/.
export const HERO_PROBLEM_LINE =
  "Screens, dry indoor air and too little sleep: skin carries all of it by mid-afternoon. Two steps each morning: Clarity Essence™, an oil-free essence of peptides, niacinamide and hyaluronic acid, then Clarity Day Crème™, with ceramides and squalane, for skin that feels comfortable and hydrated through the working day.";

export default function HomeHero() {
  const essence = getProductOrThrow("chiarel-essence");

  return (
    <section className="pb-12 pt-5 md:pb-16 md:pt-6 lg:pb-20">
      <Container>
        <Grid className="items-baseline border-b border-hairline pb-5">
          <p className="col-span-4 text-eyebrow uppercase md:col-span-4">CHIAREL™ · The two-step morning ritual</p>
          <p className="col-span-4 text-eyebrow uppercase md:col-span-4 md:col-start-5 md:text-right lg:col-span-4 lg:col-start-9">
            Isola del Liri, Italy
          </p>
        </Grid>

        <Grid className="mt-8 gap-y-8 md:mt-12 lg:gap-y-12">
          <div className="hero-in col-span-4 md:col-span-8 lg:col-span-6">
            <h1 className="poster font-serif">
              <span className="poster-a">By three,</span>{" "}
              <span className="poster-b">the day</span>{" "}
              <span className="poster-c">shows.</span>
            </h1>
            <p className="mt-6 max-w-[40rem] text-lead text-ink md:mt-8 lg:text-[1.375rem]">
              {HERO_PROBLEM_LINE}
            </p>
            <div className="mt-8 md:mt-10">
              <Link
                href="/ritual"
                className="btn-press inline-flex min-h-[48px] items-center bg-ink px-10 text-eyebrow uppercase text-ivory transition hover:bg-ochre"
              >
                See the two-step morning ritual
              </Link>
            </div>
            {isPurchasable(essence) && (
              <p className="mt-8 text-caption leading-relaxed">
                From{" "}
                <span className="tabular-nums font-serif text-h4">
                  ${perDayPrice(reorderPrice(essence.price.subscription))}
                </span>{" "}
                a day
                <span className="mt-1 block text-ink">
                  ${reorderPrice(essence.price.subscription)} every {REORDER_DAYS} days with
                  quarterly reorder · ${essence.price.oneTime} one-time
                </span>
              </p>
            )}
            <p className="mt-10 max-w-[40rem] text-[1.125rem] leading-[1.65] text-ink lg:text-lead">
              Made to order in small batches in Isola del Liri, with Natural
              You Srl, guided by pharmacist Grazia Savoriti. Five formulations
              make one ritual, from the face to the neck and décolleté, where
              skin is rarely given a step of its own. A first order carries the
              90-Day Guarantee.
            </p>
          </div>

          {/* Below the lg breakpoint the photograph leads, so the product world is
              the first thing seen on a phone; at lg the two columns sit side by
              side and the order is unchanged. DOM order stays text first. */}
          <div className="relative order-first col-span-4 md:col-span-6 lg:order-none lg:col-span-6 lg:col-start-7">
            <div
              className="relative aspect-[5/4] w-full bg-ochre lg:aspect-[100/115]"
              style={{ backgroundImage: "linear-gradient(155deg, rgb(255 255 255 / 0.06) 0%, rgb(50 49 45 / 0.34) 100%)" }}
            >
              <div className="absolute -bottom-4 -right-4 left-4 top-4 border border-ink md:-bottom-6 md:-right-6 md:left-6 md:top-6 lg:-bottom-8 lg:-right-8 lg:left-12 lg:top-12">
                <ResponsiveImage
                  src="/assets/products/clarity-essence-mirror-scene.jpg"
                  alt="Clarity Essence™ in its glass bottle standing on a mirror, reflected beneath it, framed by a frosted flower and green CHIAREL velvet ribbon"
                  sizes="(max-width: 768px) 90vw, (max-width: 1024px) 50vw, 46vw"
                  priority
                  className="object-cover object-[50%_50%]"
                />
              </div>
              <span
                aria-hidden="true"
                className="vert-word absolute -right-10 top-0 hidden lg:-right-14 text-eyebrow uppercase lg:block"
              >
                Clarity Essence™
              </span>
            </div>
            <p className="mt-10 flex justify-between gap-4 border-t border-ink pt-3 text-caption">
              <span>Clarity Essence™</span>
              <span>Step one, every morning</span>
            </p>
          </div>
        </Grid>
      </Container>
    </section>
  );
}
