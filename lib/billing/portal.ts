// Stripe Customer Portal for quarterly reorder plans (D2 in the quarterly-billing spec):
// Stripe hosts cancel, payment method and invoices, so no card data ever touches this server.
// The portal configuration is found (or created once) by metadata, so nothing has to be
// set up by hand in the dashboard and no environment variable is needed.
import { stripe } from "@/lib/stripe";

const CONFIG_TAG = "reorder-v1";
let cachedConfigId: string | null = null;

export async function portalConfigurationId(): Promise<string> {
  if (cachedConfigId) return cachedConfigId;
  const existing = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
  const found = existing.data.find((c) => c.metadata?.chiarel === CONFIG_TAG);
  if (found) {
    cachedConfigId = found.id;
    return found.id;
  }
  const created = await stripe.billingPortal.configurations.create(
    {
      metadata: { chiarel: CONFIG_TAG },
      business_profile: { headline: "Manage your CHIAREL quarterly reorder" },
      features: {
        // Cancelling ends the plan now: no further renewal is charged. The delivery already
        // paid for is not refunded by cancelling (see the refund policy), so no proration.
        subscription_cancel: { enabled: true, mode: "immediately", proration_behavior: "none" },
        payment_method_update: { enabled: true },
        invoice_history: { enabled: true },
        customer_update: { enabled: true, allowed_updates: ["address", "name"] },
        subscription_update: { enabled: false },
      },
    },
    { idempotencyKey: `portal-config-${CONFIG_TAG}` },
  );
  cachedConfigId = created.id;
  return created.id;
}

/** A one-time Stripe-hosted session for this Stripe customer. Returns the URL. */
export async function createPortalSession(stripeCustomerId: string, returnUrl: string): Promise<string> {
  const session = await stripe.billingPortal.sessions.create({
    customer: stripeCustomerId,
    configuration: await portalConfigurationId(),
    return_url: returnUrl,
  });
  return session.url;
}

/** Test seam: forget the cached configuration id. */
export function resetPortalCache(): void {
  cachedConfigId = null;
}
