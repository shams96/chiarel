import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center px-6 py-16 text-center">
      <p className="text-[12px] uppercase tracking-[0.3em] text-ochre">
        CHIAREL™
      </p>
      <h1 className="mt-6 font-serif text-3xl text-ink">Page not found</h1>
      <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink">
        The page you&rsquo;re looking for doesn&rsquo;t exist, or may have moved.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
        <Link
          href="/shop"
          className="btn-press bg-ochre whitespace-nowrap px-6 py-3 text-[12px] uppercase tracking-[0.2em] sm:px-8 sm:tracking-[0.25em] text-ivory transition hover:bg-garden"
        >
          Shop the House
        </Link>
        <Link
          href="/"
          className="border-b border-ochre whitespace-nowrap pb-0.5 text-[12px] uppercase tracking-[0.18em] text-ochre"
        >
          Return home
        </Link>
      </div>
    </div>
  );
}
