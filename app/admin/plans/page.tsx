"use client";

// Quarterly reorder plans: each plan's state, its next renewal, and the one action that can
// need a person: starting the 90-day clock when shipping could not reach Stripe. The API
// restricts this to Admin and Member.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Field,
  Loading,
  PageHeader,
  PageShell,
  Stat,
  StatGrid,
  Table,
  inputClass,
  tdClass,
} from "@/components/admin/ui";

type Plan = {
  id: string;
  email: string;
  status: string;
  statusLabel: string;
  stripeSubscriptionId: string;
  createdAt: string;
  nextRenewalAt: string | null;
  originOrderId: string;
  originFulfilment: string;
  originShippedAt: string | null;
  needsRelease: boolean;
};
type Payload = { summary: Record<string, number>; plans: Plan[] };

const TONE: Record<string, "ok" | "warn" | "danger" | "muted"> = {
  active: "ok",
  held: "warn",
  paused: "muted",
  past_due: "danger",
  cancelled: "muted",
};
const STATUSES = ["", "held", "active", "paused", "past_due", "cancelled"];
const dateText = (v: string | null) => (v ? new Date(v).toLocaleDateString() : "—");

export default function AdminPlansPage() {
  const [data, setData] = useState<Payload | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const p = new URLSearchParams({ take: "100" });
    if (status) p.set("status", status);
    const res = await fetch(`/api/admin/plans?${p}`);
    setLoading(false);
    if (res.status === 403) return setError("Your account does not have access to reorder plans.");
    if (!res.ok) return setError("Failed to load plans.");
    setData(await res.json());
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  async function release(id: string) {
    setBusy(id);
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/admin/plans/${id}/release`, { method: "POST" });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return setError(json.error ?? "Could not release the plan.");
    setNotice("Plan released. The first renewal is now 90 days after the first order shipped.");
    load();
  }

  const s = data?.summary;
  const stuck = data?.plans.filter((p) => p.needsRelease).length ?? 0;

  return (
    <PageShell>
      <PageHeader
        eyebrow="Billing"
        title="Reorder plans"
        subtitle="Quarterly reorder subscriptions. A plan is held until its first order ships, then renews every 90 days."
      />

      {s && (
        <StatGrid>
          <Stat label="Held" value={String(s.held ?? 0)} />
          <Stat label="Active" value={String(s.active ?? 0)} />
          <Stat label="Payment failed" value={String(s.past_due ?? 0)} />
          <Stat label="Cancelled" value={String(s.cancelled ?? 0)} />
        </StatGrid>
      )}

      {stuck > 0 && (
        <Alert kind="error">
          {stuck} plan{stuck === 1 ? " has" : "s have"} shipped but {stuck === 1 ? "was" : "were"} not released. Use
          Release on the row to start the 90-day clock.
        </Alert>
      )}
      {error && <Alert kind="error">{error}</Alert>}
      {notice && <Alert kind="success">{notice}</Alert>}

      <div className="mb-6 max-w-xs">
        <Field label="State">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
            {STATUSES.map((v) => (
              <option key={v} value={v}>
                {v ? v.replace("_", " ") : "All"}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {data && data.plans.length > 0 && (
        <Table head={["Customer", "State", "First order", "Next renewal", "Stripe subscription", ""]}>
          {data.plans.map((p) => (
            <tr key={p.id}>
              <td className={tdClass}>{p.email}</td>
              <td className={tdClass}>
                <Badge tone={TONE[p.status] ?? "muted"}>{p.status.replace("_", " ")}</Badge>
              </td>
              <td className={`${tdClass} whitespace-nowrap`}>
                <Link href={`/admin/orders/${p.originOrderId}`} className="text-garden underline underline-offset-4 hover:text-ochre">
                  {p.originOrderId.slice(-8)}
                </Link>
                <span className="text-ink"> · {p.originFulfilment}</span>
              </td>
              <td className={`${tdClass} whitespace-nowrap`}>{dateText(p.nextRenewalAt)}</td>
              <td className={`${tdClass} break-all`}>{p.stripeSubscriptionId}</td>
              <td className={tdClass}>
                {p.needsRelease && (
                  <Button variant="secondary" onClick={() => release(p.id)} disabled={busy === p.id}>
                    {busy === p.id ? "Releasing…" : "Release"}
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </Table>
      )}
      {data && data.plans.length === 0 && !loading && (
        <EmptyState title="No reorder plans" text="A plan appears here when a customer pays for a quarterly reorder." />
      )}
      {loading && !data && <Loading />}
    </PageShell>
  );
}
