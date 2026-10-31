"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { paymentRequest, savePaymentReport, clearPaymentRequest, type PaymentRequest } from "@/lib/payment-actions";
import { notifyRentozi } from "@/lib/messaging";
import { currentBalance } from "@/lib/accounting";
import { useRouter } from "next/navigation";
import Link from "next/link";


function formatMK(amount: number) {
  return new Intl.NumberFormat("en-MW", {
    style: "currency",
    currency: "MWK",
    minimumFractionDigits: 0,
  })
    .format(amount)
    .replace("MWK", "MK");
}

export default function TenantPayPage() {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);
  const [phase, setPhase] = useState("");
  const inFlight = useRef(false);
  const request = useRef<PaymentRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [tenantId, setTenantId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [houseCode, setHouseCode] = useState("");
  const [houseName, setHouseName] = useState("");
  const [bankAccount, setBankAccount] = useState("");
  const [rent, setRent] = useState(0);
  const [nextDue, setNextDue] = useState<string | null>(null);
  const [balance, setBalance] = useState(0);

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("Bank Transfer");
  const [reference, setReference] = useState("");
  const [paidDate, setPaidDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState("");
  const [bankName, setBankName] = useState("");
  const [airtel, setAirtel] = useState("");
  const [mpamba, setMpamba] = useState("");

  const router = useRouter();


  useEffect(() => {
    async function load() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.push("/auth/login");
        return;
      }

      const { data: tenant } = await supabase
        .from("tenants")
        .select(
          `id, full_name, landlord_id, houses ( name, code, monthly_rent, bank_account )`
        )
        .eq("auth_user_id", session.user.id)
        .maybeSingle();

      if (!tenant) {
        setError("No tenant profile linked to this login");
        setLoading(false);
        return;
      }

      const house = Array.isArray(tenant.houses)
        ? tenant.houses[0]
        : tenant.houses;

      setTenantId(tenant.id);
      setName(tenant.full_name || "");
      setHouseName(house?.name || "");
      setHouseCode(house?.code || "");
      const { data: landlord } = await supabase
        .from("landlords")
        .select("bank_name, bank_account, airtel_number, mpamba_number")
        .eq("id", tenant.landlord_id)
        .maybeSingle();
      setBankAccount(house?.bank_account || landlord?.bank_account || "");
      setBankName(landlord?.bank_name || "Bank transfer");
      setAirtel(landlord?.airtel_number || "");
      setMpamba(landlord?.mpamba_number || "");
      setRent(Number(house?.monthly_rent || 0));
      setReference(
        `${house?.code || "H"}-${(tenant.full_name || "").replace(/\s+/g, "")}`
      );
      setAmount(String(house?.monthly_rent || ""));

      const { data: bal } = await supabase
        .from("tenant_balances")
        .select("*")
        .eq("tenant_id", tenant.id)
        .maybeSingle();

      if (bal) {
        setBalance(currentBalance(bal, Number(house?.monthly_rent || 0)));
        setNextDue(bal.next_due_date);
      }

      setLoading(false);
    }
    load();
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const paymentAmount = Number(amount);
    if (!tenantId || !Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      setError("Enter a valid amount greater than zero");
      return;
    }


    if (inFlight.current || saved) return;
    inFlight.current = true; setSubmitting(true); setPhase("Submitting…"); setError(null); setSuccess(null);
    let committed = false;
    try {
      const report = { tenant_id: tenantId, amount: paymentAmount, method, reference_used: reference || null, paid_date: paidDate, status: "pending", notes: notes || null };
      request.current = await paymentRequest(tenantId, report, request.current);
      await savePaymentReport(supabase, report, request.current.id);
      committed = true; setSaved(true); setSuccess("Payment submitted for confirmation. Do not submit again."); setPhase("Payment submitted · notifying landlord…");
      const { data: recipient, error: recipientError } = await supabase.rpc("landlord_notify_email", { p_tenant_id: tenantId });
      const delivery = !recipientError && recipient
        ? await notifyRentozi({ to: recipient, request_id: "payment-report-" + request.current.id, subject: "Rent payment awaiting confirmation", html: '<p>A tenant has reported a payment. Sign in to review it.</p><p><a href="https://rentozi.netlify.app/pending">Review pending payments</a></p>' })
        : { ok: false };
      setSuccess(delivery.ok ? "Payment reported. Your landlord has been notified." : "Payment reported. Email delivery could not be confirmed; contact your landlord. Do not submit again.");
      setNotes("");
    } catch (e: any) {
      if (committed) setSuccess("Payment reported. Email delivery could not be confirmed; do not submit again.");
      else setError("Could not confirm submission. Retry the same details safely. " + e.message);
    } finally { inFlight.current = false; setSubmitting(false); setPhase(""); }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-slate-500">Loading...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b">
        <div className="max-w-lg mx-auto px-4 min-h-14 py-3 flex flex-wrap items-center gap-4">
          <Link href="/tenant" className="text-sm text-slate-600">
            ← Back
          </Link>
          <h1 className="font-bold text-slate-900">Make Payment</h1>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-6 space-y-4">
        <div className="bg-white rounded-2xl border p-5 shadow-sm">
          <p className="font-semibold text-slate-900">{houseName}</p>
          <p className="text-sm text-slate-500">{name}</p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div>
              <p className="text-xs text-slate-500">Monthly rent</p>
              <p className="font-semibold">{formatMK(rent)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Next due</p>
              <p className="font-semibold">{nextDue || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Balance</p>
              <p className="font-bold text-red-600">{formatMK(balance)}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border p-5 shadow-sm space-y-3">
          <h2 className="font-semibold text-slate-900">Where to pay</h2>
          <div className="text-sm space-y-2">
            {bankAccount && <div className="flex justify-between gap-2">
              <span className="text-slate-500">{bankName}</span>
              <span className="font-semibold text-right">{bankAccount}</span>
            </div>}
            {airtel && <div className="flex justify-between gap-2">
              <span className="text-slate-500">Airtel Money</span>
              <span className="font-semibold">{airtel}</span>
            </div>}
            {mpamba && <div className="flex justify-between gap-2">
              <span className="text-slate-500">TNM Mpamba</span>
              <span className="font-semibold">{mpamba}</span>
            </div>}
            {!bankAccount && !airtel && !mpamba && <p>Contact your landlord for confirmed payment details before transferring money.</p>}
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Reference</span>
              <span className="font-bold text-emerald-700 text-right break-all">
                {reference}
              </span>
            </div>
          </div>
          <p className="text-xs text-slate-400">
            Use the exact reference so your payment can be matched quickly.
          </p>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-100 rounded-xl text-red-700 text-sm">
            {error}
          </div>
        )}
        {success && (
          <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-800 text-sm">
            {success}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border p-5 shadow-sm space-y-3"
        >
          <h2 className="font-semibold text-slate-900">I have paid</h2>
          <fieldset disabled={submitting || saved} className="space-y-3">
          <p className="text-xs text-slate-500">
            After you transfer, submit the details below for the landlord to
            confirm.
          </p>

          <div>
            <label className="text-xs font-semibold text-slate-500">
              Amount (MK)
            </label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full border rounded-xl px-3 py-2.5 text-sm mt-1"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500">
              Method
            </label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="w-full border rounded-xl px-3 py-2.5 text-sm mt-1"
            >
              <option>Bank Transfer</option>
              <option>Airtel Money</option>
              <option>TNM Mpamba</option>
              <option>Cash</option>
              <option>Other</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500">
              Reference used
            </label>
            <input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              className="w-full border rounded-xl px-3 py-2.5 text-sm mt-1"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500">
              Date paid
            </label>
            <input
              type="date"
              value={paidDate}
              onChange={(e) => setPaidDate(e.target.value)}
              className="w-full border rounded-xl px-3 py-2.5 text-sm mt-1"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-500">
              Notes (optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Transaction ID, phone used, etc."
              className="w-full border rounded-xl px-3 py-2.5 text-sm mt-1"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || saved} aria-busy={submitting}
            className="w-full bg-green-600 hover:bg-green-700 disabled:bg-green-400 text-white font-semibold py-3 rounded-xl"
          >
            {phase || (saved ? "Payment submitted" : "Submit payment report")}
          </button>
          </fieldset>
          <p role="status" aria-live="polite" className="text-sm">{phase || (saved ? success : "")}</p>
          {saved && !submitting && <button type="button" className="text-emerald-700 underline text-sm" onClick={() => { if (tenantId) clearPaymentRequest(tenantId); request.current = null; setSaved(false); setSuccess(null); setAmount(""); setReference(""); }}>Report another payment</button>}
        </form>
      </main>
    </div>
  );
}
