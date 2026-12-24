"use client";

import { useEffect, useRef, useState } from "react";
import ResponsiveImage from "@/components/ResponsiveImage";
import { motion, useReducedMotion } from "framer-motion";
import { getHeroEntrance } from "@/lib/motion";
import { NEUTRAL_FRAME_BG } from "@/lib/color";
import type { ProductGalleryImage } from "@/lib/products";

// See claudedocs/specs/product-image-gallery/ for the spec/plan this
// implements. Single-image products render as one hero image; the thumbnail
// rail and swipe track only mount once a product actually has more than one
// gallery image.
// Studio shots are 4:5 with the product in the middle band. On phones the
// frame is square, so anchor the crop high enough to keep the whole product.
const studioFit = (img: ProductGalleryImage) =>
  img.role === "studio" ? "object-[50%_95%] md:object-center" : "";

// Plain descriptions of what each image shows, so the rail reads as a sequence instead of
// anonymous squares. Labels describe the picture, never a claim (a portrait is "Portrait", not
// "Application", unless the photo really shows the product being applied).
const ROLE_LABEL: Record<NonNullable<ProductGalleryImage["role"]>, string> = {
  studio: "The scene",
  hero: "The product",
  application: "Portrait",
  lifestyle: "In situ",
  texture: "Texture",
  ingredient: "Ingredient",
  detail: "Detail",
};
const labelOf = (img: ProductGalleryImage) => (img.role ? ROLE_LABEL[img.role] : undefined);

export default function ProductGallery({
  images,
  step,
  badge,
}: {
  images: ProductGalleryImage[];
  step?: string | null;
  badge?: string;
}) {
  const reduceMotion = useReducedMotion();
  const variants = getHeroEntrance(step);
  const [loaded, setLoaded] = useState(false);
  const [active, setActive] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const isMultiple = images.length > 1;
  const current = images[active] ?? images[0];

  // Keep `active` in sync when the visitor scroll-snaps/swipes the track
  // directly, rather than only updating it from thumbnail clicks.
  useEffect(() => {
    if (!isMultiple) return;
    const track = trackRef.current;
    if (!track) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const index = Math.round(track.scrollLeft / track.clientWidth);
        setActive((prev) => (prev === index ? prev : index));
      });
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      track.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [isMultiple]);

  const goTo = (index: number) => {
    const clamped = Math.max(0, Math.min(images.length - 1, index));
    setActive(clamped);
    const track = trackRef.current;
    if (track) {
      track.scrollTo({
        left: clamped * track.clientWidth,
        behavior: reduceMotion ? "auto" : "smooth",
      });
    }
  };

  return (
    <div
      className={isMultiple ? "flex flex-col" : undefined}
      role={isMultiple ? "group" : undefined}
      aria-roledescription={isMultiple ? "image gallery" : undefined}
      aria-label={isMultiple ? current.alt : undefined}
      onKeyDown={
        isMultiple
          ? (e) => {
              const keys: Record<string, number> = {
                ArrowRight: active + 1,
                ArrowLeft: active - 1,
                Home: 0,
                End: images.length - 1,
              };
              if (e.key in keys) {
                // Stop the focused scroll track also scrolling natively.
                e.preventDefault();
                goTo(keys[e.key]);
              }
            }
          : undefined
      }
    >
      {isMultiple && (
        <div className="order-2 mt-3 hidden gap-2 overflow-x-auto p-1 [scrollbar-width:none] md:flex lg:hidden [&::-webkit-scrollbar]:hidden">
          {images.map((img, i) => (
            <div key={img.src} className="flex w-14 flex-none flex-col lg:w-full">
              <button
                type="button"
                onClick={() => goTo(i)}
                aria-current={i === active}
                aria-label={`View image ${i + 1} of ${images.length}: ${img.alt}`}
                className={`relative aspect-[4/5] w-14 flex-none overflow-hidden border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ochre lg:w-full ${
                  i === active ? "border-ink" : "border-ink/15 hover:border-ink/50"
                }`}
                style={{ backgroundColor: NEUTRAL_FRAME_BG }}
              >
                <ResponsiveImage src={img.src} alt="" priority sizes="(min-width: 1024px) 80px, 56px" className="object-cover" />
              </button>
              {labelOf(img) && (
                <span
                  aria-hidden="true"
                  className={`mt-1.5 block text-center text-[10px] uppercase leading-tight tracking-[0.14em] ${
                    i === active ? "text-ink" : "text-soft"
                  }`}
                >
                  {labelOf(img)}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
      {/* Desktop: a two-column grid of large, captioned tiles (the La Mer pattern) instead of a
          thumbnail rail plus one image. An odd last tile spans both columns. Hidden below lg,
          where the swipe track and thumbnail row above take over. */}
      {isMultiple && (
        <div className="hidden lg:grid lg:grid-cols-2 lg:gap-3">
          {images.map((img, i) => {
            const spansTwo = images.length % 2 === 1 && i === images.length - 1;
            return (
              <figure
                key={img.src}
                className={`photo-fade relative m-0 overflow-hidden ${spansTwo ? "col-span-2 aspect-[3/2]" : "aspect-[4/5]"}`}
                style={{ backgroundColor: NEUTRAL_FRAME_BG }}
              >
                <ResponsiveImage
                  src={img.src}
                  alt={img.alt}
                  priority={i < 2}
                  sizes="(min-width: 1024px) 30vw, 100vw"
                  className={`object-cover ${studioFit(img)}`}
                />
                {i === 0 && badge && (
                  <span className="absolute left-4 top-4 photo-label text-[12px]">
                    {badge}
                  </span>
                )}
                {labelOf(img) && (
                  <figcaption
                    aria-hidden="true"
                    className="absolute bottom-4 left-4 photo-label text-[11px]"
                  >
                    {labelOf(img)}
                  </figcaption>
                )}
              </figure>
            );
          })}
        </div>
      )}
      {/* Fixed aspect ratio reserves the space before any image loads, so the
          gallery never shifts the buy box (no CLS). tabIndex makes the
          swipe track reachable by keyboard: arrows, Home and End change image. */}
      <div
        className={`photo-fade relative order-1 aspect-[5/4] max-md:aspect-square w-full overflow-hidden ${isMultiple ? "lg:hidden" : "lg:order-none"} focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ochre md:aspect-[4/5]`}
        style={{ backgroundColor: NEUTRAL_FRAME_BG }}
      >
        {isMultiple ? (
          <div
            ref={trackRef}
            tabIndex={0}
            role="region"
            aria-label="Product images"
            className="flex h-full w-full focus:outline-none snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          >
            {images.map((img, i) => (
              <div
                key={img.src}
                className="relative h-full w-full flex-none snap-start snap-always"
                role="group"
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${images.length}`}
                aria-hidden={i !== active}
              >
                <ResponsiveImage
                  src={img.src}
                  alt={img.alt}
                  priority={i === 0}
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className={`object-cover ${studioFit(img)}`}
                  onLoad={i === 0 ? () => setLoaded(true) : undefined}
                />
              </div>
            ))}
          </div>
        ) : (
          <motion.div
            className="relative h-full w-full"
            initial={reduceMotion ? false : "hidden"}
            animate={loaded ? "visible" : "hidden"}
            variants={reduceMotion ? undefined : variants}
          >
            <ResponsiveImage
              src={current.src}
              alt={current.alt}
              priority
              sizes="(max-width: 768px) 100vw, 50vw"
              className={`object-cover ${studioFit(current)}`}
              onLoad={() => setLoaded(true)}
            />
          </motion.div>
        )}

        {labelOf(current) && (
          <span
            aria-hidden="true"
            className="absolute bottom-4 left-4 photo-label text-[11px] max-md:bottom-12"
          >
            {labelOf(current)}
          </span>
        )}

        {badge && (
          <span className="absolute left-4 top-4 photo-label text-[12px]">
            {badge}
          </span>
        )}

        {/* Phones: swipe, with tappable position dots (44px-tall hit areas)
            instead of a thumbnail rail, which would push the buy box below
            the first screen. md uses a thumbnail row below the image; lg+
            uses a vertical rail on the left (Phase 7, image treatment D). */}
        {isMultiple && (
          <div className="absolute inset-x-0 bottom-1 flex justify-center md:hidden">
           <div className="flex rounded-full bg-ivory/85 px-1">
            {images.map((img, i) => (
              <button
                key={img.src}
                type="button"
                onClick={() => goTo(i)}
                aria-current={i === active}
                aria-label={`Show image ${i + 1} of ${images.length}`}
                className="flex h-11 w-11 items-center justify-center"
              >
                <span
                  className={`block h-1.5 rounded-full transition-colors ${
                    i === active ? "w-5 bg-ochre" : "w-1.5 bg-ink/35"
                  }`}
                />
              </button>
            ))}
           </div>
          </div>
        )}

        {/* Screen-reader-only status so a non-visual visitor knows which
            image is active without relying on the thumbnail's visual state. */}
        {isMultiple && (
          <span aria-live="polite" className="sr-only">
            Image {active + 1} of {images.length}: {current.alt}
          </span>
        )}
      </div>

    </div>
  );
}
