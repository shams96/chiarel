"use client";

import { useState } from "react";

// Opens the Stripe-hosted portal (cancel, payment method, invoices). The server decides
// which Stripe customer this is from the signed-in session; nothing is sent from here.
export default function ManagePlanButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/account/billing-portal", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (res.ok && data.url) {
        window.location.assign(data.url);
        return;
      }
      setError(data.error ?? "We could not open your plan just now. Please try again.");
    } catch {
      setError("We could not open your plan just now. Please try again.");
    }
    setBusy(false);
  }

  return (
    <div className="mt-5">
      <button
        type="button"
        onClick={open}
        disabled={busy}
        className="min-h-[44px] border border-ink px-6 text-[12px] uppercase tracking-[0.14em] text-ink disabled:opacity-70"
      >
        {busy ? "Opening…" : "Manage plan"}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-[13px] leading-relaxed text-ink">
          {error}
        </p>
      )}
    </div>
  );
}
