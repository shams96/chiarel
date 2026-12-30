// Plain-text emails for a quarterly reorder plan: renewal reminder, failed payment, cancelled.
// They state only what the plan and Stripe's invoice hold. Pure composers (testable) plus one
// sender; a mail problem is logged by the caller and never fails a webhook.
import { sendMail } from "@/lib/mail";
import { REORDER_DAYS } from "@/lib/pricing";
import { ORDERS_EMAIL, SITE_URL } from "@/lib/seo";

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const manageLine = `Manage or cancel any time from your account at ${SITE_URL}/account, or write to ${ORDERS_EMAIL}.`;

export type PlanEmailKind = "reminder" | "payment_failed" | "cancelled";

export function composePlanEmail(
  kind: PlanEmailKind,
  info: { renewsAt?: Date | null; amountCents?: number | null },
): { subject: string; text: string } {
  const amount = typeof info.amountCents === "number" ? money(info.amountCents) : null;
  const when = info.renewsAt ? dateFormat.format(info.renewsAt) : null;

  if (kind === "reminder") {
    return {
      subject: "Your CHIAREL quarterly reorder renews soon",
      text: [
        "Your quarterly reorder renews soon.",
        "",
        when ? `Renewal date: ${when}` : `Renews every ${REORDER_DAYS} days.`,
        ...(amount ? [`Amount: ${amount} (including any tax), charged to the card on file.`] : []),
        "Shipping is complimentary.",
        "",
        "Nothing to do if you would like it to continue.",
        manageLine,
        "",
        "CHIAREL",
      ].join("\n"),
    };
  }
  if (kind === "payment_failed") {
    return {
      subject: "Your CHIAREL quarterly reorder payment did not go through",
      text: [
        "We could not take payment for your quarterly reorder.",
        "",
        "We will try the card again over the next few days. To avoid a gap, you can update your card from your account.",
        manageLine,
        "",
        "If the payment still does not go through after several attempts, the plan ends and no order is sent.",
        "",
        "CHIAREL",
      ].join("\n"),
    };
  }
  return {
    subject: "Your CHIAREL quarterly reorder has ended",
    text: [
      "Your quarterly reorder has ended. No further renewals will be charged.",
      "",
      `If this was not what you expected, write to ${ORDERS_EMAIL}.`,
      "",
      "CHIAREL",
    ].join("\n"),
  };
}

export async function sendPlanEmail(
  to: string,
  kind: PlanEmailKind,
  info: { renewsAt?: Date | null; amountCents?: number | null },
): Promise<void> {
  const { subject, text } = composePlanEmail(kind, info);
  await sendMail({ to, subject, text, fromAccounts: false });
}
