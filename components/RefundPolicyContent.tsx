import { ORDERS_EMAIL } from "@/lib/seo";

// Single source of truth for the refund/returns text, shared between the Terms
// page (app/terms/page.tsx) and the checkout consent gate
// (app/checkout/page.tsx). Extracted so the two can never drift out of sync —
// per Stripe's own dispute-prevention guidance, a bare link to the Terms page
// isn't reliable dispute evidence; the checkout page needs the actual policy
// text present, not just a pointer to it. See
// claudedocs/specs/dispute-risk-mitigation/.
//
// Bump this whenever the refund/returns terms below change — it's written to
// each order as termsVersion, so a dispute response can point to exactly what
// the customer agreed to at the time of their specific order.
export const REFUND_POLICY_VERSION = "December 29, 2026";

export default function RefundPolicyContent() {
  return (
    <>
      <section id="guarantee">
        <h2 className="font-serif text-h4 text-ink">The 90-Day Guarantee</h2>
        <p className="mt-3">
          Every customer&rsquo;s first CHIAREL™ order is backed by a 90-day
          money-back guarantee, counted from delivery. If you are not
          satisfied, we refund the product price in full, and there is no need
          to return the product. The guarantee applies once per customer, to a
          first order only; it does not extend to later orders or subscription
          renewals, which are covered under Other orders below.
        </p>
        <p className="mt-3">To claim it:</p>
        <ol className="mt-2 list-decimal space-y-1 pl-6">
          <li>
            Email{" "}
            <a href={`mailto:${ORDERS_EMAIL}`} className="border-b border-ochre pb-0.5 text-ochre">
            {ORDERS_EMAIL}
          </a>{" "}
            within 90 days of delivery, with your order number.
          </li>
          <li>Customer care replies with the next step.</li>
          <li>We refund the product price to your original payment method.</li>
        </ol>
      </section>

      <section className="mt-8">
        <h2 className="font-serif text-h4 text-ink">Refunds</h2>
        <p className="mt-3">
          Refunds are issued to the original payment method. How quickly the
          money appears depends on your bank or card issuer. Shipping is
          complimentary on every order, so there is no shipping charge to
          refund.
        </p>
      </section>

      <section className="mt-8">
        <h2 className="font-serif text-h4 text-ink">Damaged or incorrect orders</h2>
        <p className="mt-3">
          If your order arrives damaged, defective or incorrect, email{" "}
          <a href={`mailto:${ORDERS_EMAIL}`} className="border-b border-ochre pb-0.5 text-ochre">
            {ORDERS_EMAIL}
          </a>{" "}
          within 7 days of delivery with your order number and photos. We will
          replace it or refund it, and we pay the return postage if one is
          needed.
        </p>
      </section>

      <section className="mt-8">
        <h2 className="font-serif text-h4 text-ink">Other orders</h2>
        <p className="mt-3">
          For orders the 90-Day Guarantee does not cover, you may return
          products within 28 days of delivery, provided they are unused and
          unopened with their security seals intact. Email us your order number
          and we will send return instructions. Return postage is paid by the
          customer, and the product price is refunded once the parcel reaches
          us and has been checked.
        </p>
      </section>
    </>
  );
}
