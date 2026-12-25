import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Gift, History, CheckCircle2, X, Smartphone, RefreshCw, User, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiErrorDetail } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

const fmt = (v) => `₵${Number(v || 0).toFixed(2)}`;
const DEPOSIT_IMAGES = {
  mtn: "/payment-methods/mtn-momo.png",
  telecel: "/payment-methods/telecel-cash.png",
  airteltigo: "/payment-methods/airteltigo-money.png",
};
const WITHDRAW_METHODS = [
  { id: "mtn", label: "MTN MoMo", image: "/payment-methods/mtn-momo.png" },
  { id: "telecel", label: "Telecel Cash", image: "/payment-methods/telecel-cash.png" },
  { id: "airteltigo", label: "AirtelTigo Money", image: "/payment-methods/airteltigo-money.png" },
];

export default function CashierPage({ focusSection = null } = {}) {
  const { user, setBalance, reload } = useAuth();
  const [status, setStatus] = useState(null);
  const [txns, setTxns] = useState([]);
  const [withdrawMethod, setWithdrawMethod] = useState("mtn");
  const [depAmt, setDepAmt] = useState("");
  const [depositPhone, setDepositPhone] = useState("");
  const [depositMethod, setDepositMethod] = useState("");
  const [depositOtp, setDepositOtp] = useState("");
  const [pendingPayment, setPendingPayment] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("nexus_opustack_pending") || "null");
      const params = new URLSearchParams(window.location.search);
      if (params.get("payment") === "opustack" && params.get("reference") && !localStorage.getItem("nexus_opustack_stage")) {
        return { reference: params.get("reference"), message: "Check your payment status to confirm the deposit." };
      }
      return saved;
    } catch { return null; }
  });
  const [wdAmt, setWdAmt] = useState("");
  const [wdPhone, setWdPhone] = useState("");
  const [destination, setDestination] = useState("");
  const [busy, setBusy] = useState(false);
  const [withdrawRequirementError, setWithdrawRequirementError] = useState("");
  const [withdrawReceipt, setWithdrawReceipt] = useState(null);
  const [withdrawNotice, setWithdrawNotice] = useState(null);
  const withdrawalAudioRef = useRef(null);
  const [withdrawOpen, setWithdrawOpen] = useState(focusSection === "withdraw");
  const [withdrawalFlowStage, setWithdrawalFlowStage] = useState(() => {
    try { return Number(JSON.parse(localStorage.getItem("nexus_opustack_stage") || "null")?.stageId || 0); } catch { return 0; }
  });
  const [approvedWithdrawalStages, setApprovedWithdrawalStages] = useState(() => {
    try { return JSON.parse(localStorage.getItem("nexus_opustack_stage") || "null")?.approved || []; } catch { return []; }
  });
  const [stagePhone, setStagePhone] = useState("");
  const [stagePendingPayment, setStagePendingPayment] = useState(() => {
    try { return JSON.parse(localStorage.getItem("nexus_opustack_stage") || "null"); } catch { return null; }
  });

  const load = useCallback(async () => {
    try {
      const [s, t] = await Promise.all([
        api.get("/wallet/status"),
        api.get("/wallet/transactions"),
      ]);
      setStatus(s.data);
      setTxns(t.data || []);
    } catch (e) {
      toast.error(formatApiErrorDetail(e?.response?.data?.detail) || "Unable to load wallet");
    }
  }, []);

  useEffect(() => {
    if (focusSection === "withdraw") setWithdrawOpen(true);
  }, [focusSection]);

  useEffect(() => {
    if (withdrawOpen && focusSection === "withdraw") {
      document.getElementById("withdraw-options")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [withdrawOpen, focusSection]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [load]);

  const bonusAvailable = Boolean(status?.first_deposit_bonus_available);
  const bonusCap = Number(status?.first_deposit_bonus_cap || 50);
  const depositAmount = Number(depAmt || 0);
  const previewBonus = bonusAvailable && depositAmount >= Number(status?.min_deposit ?? 30)
    ? Math.min(depositAmount, bonusCap)
    : 0;
  const selectedWithdraw = useMemo(
    () => WITHDRAW_METHODS.find((x) => x.id === withdrawMethod) || WITHDRAW_METHODS[0],
    [withdrawMethod]
  );

  const withdrawalStages = [
    { id: 1, amount: 300, title: "Stage 1: Deposit requirement" },
    { id: 2, amount: 300, title: "Stage 2: Verification" },
    { id: 3, amount: 450, title: "Stage 3: NTT confirmation" },
  ];

  const resetWithdrawalStages = () => {
    setWithdrawalFlowStage(0);
    setApprovedWithdrawalStages([]);
    setStagePendingPayment(null);
    localStorage.removeItem("nexus_opustack_stage");
  };



  const deposit = async () => {
    const amount = Number(depAmt);
    if (!Number.isFinite(amount) || amount < Number(status?.min_deposit ?? 30)) return toast.error(`Minimum deposit is ${fmt(status?.min_deposit ?? 30)}`);
    if (!depositMethod) return toast.error("Select a mobile money network first");
    if (!depositPhone.trim()) return toast.error("Enter the mobile money number that will approve this payment");
    setBusy(true);
    try {
      const { data } = await api.post("/wallet/deposit", { amount, method: depositMethod, phone_number: depositPhone.trim(), customer_name: user?.name || undefined });
      if (!data.reference) throw new Error("Missing payment reference");
      const pending = { reference: data.reference, next_action: data.next_action, message: data.message || "Complete payment on OpusTack checkout, then check payment." };
      localStorage.setItem("nexus_opustack_pending", JSON.stringify(pending));
      setPendingPayment(pending);
      await load();
      if (data.checkout_url?.startsWith("https://")) window.location.assign(data.checkout_url);
    } catch (e) {
      toast.error(formatApiErrorDetail(e?.response?.data?.detail) || "Could not start payment");
    } finally { setBusy(false); }
  };

  const submitDepositOtp = async () => {
    if (!pendingPayment?.reference || !/^\d{4,12}$/.test(depositOtp)) return toast.error("Enter the SMS verification code");
    setBusy(true);
    try {
      const { data } = await api.post("/wallet/deposit/submit-otp", { reference: pendingPayment.reference, otp: depositOtp });
      setDepositOtp("");
      if (data.status === "credited" || data.status === "test_success" || data.status === "failed") {
        toast.info(data.message); setPendingPayment(null); localStorage.removeItem("nexus_opustack_pending");
        await Promise.all([load(), reload()]);
      } else {
        const pending = { ...pendingPayment, next_action: "approve_prompt", message: data.message };
        setPendingPayment(pending); localStorage.setItem("nexus_opustack_pending", JSON.stringify(pending));
        toast.info(data.message || "Payment is pending");
      }
    } catch (e) { toast.error(formatApiErrorDetail(e?.response?.data?.detail) || "Could not verify code"); }
    finally { setBusy(false); }
  };

  // Dismiss the local pending prompt only. The provider may still settle it;
  // keep the server transaction intact so a verified payment can be credited.
  const cancelPendingDeposit = () => {
    if (busy || !pendingPayment) return;
    if (!window.confirm("Cancel this payment attempt on NexusBet and start another? This clears the pending prompt here, but OpusTack may still process a payment you already approved. Check its status first if you entered your MoMo PIN.")) return;
    setPendingPayment(null);
    setDepositOtp("");
    localStorage.removeItem("nexus_opustack_pending");
    const url = new URL(window.location.href);
    if (url.searchParams.get("payment") === "opustack") {
      url.searchParams.delete("payment");
      url.searchParams.delete("reference");
      window.history.replaceState(window.history.state, "", url.toString());
    }
    toast.info("Payment prompt cleared. You can submit another payment. Any payment already approved with your MoMo PIN may still be processed.");
  };

  const checkPayment = async () => {
    if (!pendingPayment?.reference) return;
    setBusy(true);
    try {
      const { data } = await api.get(`/wallet/deposit/verify/${encodeURIComponent(pendingPayment.reference)}`);
      if (data.status === "credited") {
        toast.success("Payment confirmed. Your wallet has been credited.");
        setPendingPayment(null); localStorage.removeItem("nexus_opustack_pending"); setDepAmt(""); setDepositPhone("");
        await Promise.all([load(), reload()]);
      } else if (data.status === "test_success") {
        toast.info(data.message); setPendingPayment(null); localStorage.removeItem("nexus_opustack_pending");
      } else if (["failed", "reversed"].includes(String(data.status || "").toLowerCase())) {
        toast.error(data.message || "Payment failed or was reversed"); setPendingPayment(null); localStorage.removeItem("nexus_opustack_pending"); await load();
      } else if (data.status === "review_required") {
        toast.error(data.message || "Payment needs support review. Do not pay again.");
      } else {
        toast.info(data.message || "Still waiting for your mobile money approval");
      }
    } catch (e) { toast.error(formatApiErrorDetail(e?.response?.data?.detail) || "Could not verify payment"); }
    finally { setBusy(false); }
  };


  // Verify pending direct-charge deposits automatically. The user can still
  // press the manual check button; this background check prevents a successful
  // MoMo approval from depending on the customer remembering to do so.
  useEffect(() => {
    const reference = pendingPayment?.reference;
    if (!reference) return undefined;
    let active = true;
    let inFlight = false;
    let attempts = 0;
    let reviewNotified = false;
    const timer = setInterval(async () => {
      if (!active || inFlight || attempts >= 45) return;
      inFlight = true;
      attempts += 1;
      try {
        const { data } = await api.get(`/wallet/deposit/verify/${encodeURIComponent(reference)}`);
        if (!active) return;
        if (data.status === "credited") {
          setPendingPayment(null);
          localStorage.removeItem("nexus_opustack_pending");
          setDepAmt("");
          setDepositPhone("");
          toast.success("OpusTack confirmed your payment. Your wallet has been credited.");
          await Promise.all([load(), reload()]);
        } else if (["failed", "reversed", "test_success"].includes(String(data.status || "").toLowerCase())) {
          setPendingPayment(null);
          localStorage.removeItem("nexus_opustack_pending");
          toast.error(data.message || "The payment was not completed.");
          await load();
        } else if (data.status === "review_required" && !reviewNotified) {
          reviewNotified = true;
          toast.error(data.message || "Payment needs support review. Do not pay again.");
        }
      } catch {
        // Transient network/provider errors are retried on the next interval.
      } finally {
        inFlight = false;
      }
    }, 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [pendingPayment?.reference, load, reload]);

  const isStaff = ["super_admin", "admin", "sub_admin"].includes(String(user?.role || "").toLowerCase());

  const playWithdrawalAlert = () => {
    try {
      const ctx = withdrawalAudioRef.current;
      if (!ctx) return;
      ctx.resume?.().catch(() => {});
      [880, 660].forEach((frequency, index) => {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, ctx.currentTime + index * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + index * 0.18 + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + index * 0.18 + 0.14);
        oscillator.connect(gain); gain.connect(ctx.destination);
        oscillator.start(ctx.currentTime + index * 0.18);
        oscillator.stop(ctx.currentTime + index * 0.18 + 0.15);
      });
    } catch {}
  };

  const showWithdrawalNotification = (notice) => {
    setWithdrawNotice(notice);
    playWithdrawalAlert();
    try {
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification(notice.title, { body: notice.message, tag: notice.reference || "nexus-withdrawal" });
      }
    } catch {}
  };

  const withdraw = async () => {
    setWithdrawRequirementError("");
    const amount = Number(wdAmt);
    if (!Number.isFinite(amount) || amount < Number(status?.min_withdrawal ?? 1000)) return toast.error(`Minimum withdrawal is ${fmt(status?.min_withdrawal ?? 1000)}`);
    if (!wdPhone.trim()) return toast.error("Enter the withdrawal phone number");
    if (!destination.trim()) return toast.error("Enter payout destination");
    if (amount > Number(status?.available_balance || 0)) return toast.error("Insufficient available balance");
    if (isStaff) {
      // Unlock audio synchronously from the staff member's button tap; play only after the API accepts the request.
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass && !withdrawalAudioRef.current) withdrawalAudioRef.current = new AudioContextClass();
        withdrawalAudioRef.current?.resume?.();
      } catch {}
      try {
        if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission();
      } catch {}
      await submitWithdrawal();
      return;
    }
    setApprovedWithdrawalStages([]);
    setStagePendingPayment(null);
    setStagePhone(wdPhone.trim());
    setWithdrawalFlowStage(1);
  };

  const startStagePayment = async (stage) => {
    if (!stage) return;
    if (stage.id > 1 && !approvedWithdrawalStages.includes(stage.id - 1)) {
      return toast.error(`Stage ${stage.id - 1} must be approved before continuing`);
    }
    if (!stagePhone.trim()) return toast.error("Enter the mobile money number that will approve this payment");
    setBusy(true);
    try {
      const { data } = await api.post("/wallet/deposit", {
        amount: stage.amount,
        phone_number: stagePhone.trim(),
        customer_name: user?.name || undefined,
      });
      const pending = { stageId: stage.id, reference: data.reference, approved: approvedWithdrawalStages,
        message: data.message || "Continue to OpusTack checkout to complete your payment." };
      localStorage.setItem("nexus_opustack_stage", JSON.stringify(pending));
      setStagePendingPayment(pending);
      if (!data.checkout_url || !data.checkout_url.startsWith("https://")) throw new Error("OpusTack did not return a valid secure checkout URL.");
      window.location.assign(data.checkout_url);
      toast.success("Redirecting to OpusTack secure checkout...");
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e?.response?.data?.detail) || "Could not start stage payment");
    } finally {
      setBusy(false);
    }
  };


  const checkStagePayment = async () => {
    if (!stagePendingPayment?.reference) return;
    const currentStageId = stagePendingPayment.stageId;
    setBusy(true);
    try {
      const { data } = await api.get(`/wallet/deposit/verify/${encodeURIComponent(stagePendingPayment.reference)}`);
      const normalizedStatus = String(data.status || "").toLowerCase();
      if (["credited", "approved", "paid", "success", "completed"].includes(normalizedStatus)) {
        toast.success(`Stage ${currentStageId} payment approved.`);
        setApprovedWithdrawalStages((prev) => (prev.includes(currentStageId) ? prev : [...prev, currentStageId]));
        setStagePendingPayment(null);
        localStorage.removeItem("nexus_opustack_stage");
        await Promise.all([load(), reload()]);
        if (currentStageId < withdrawalStages.length) {
          setWithdrawalFlowStage(currentStageId + 1);
        }
      } else if (["failed", "reversed"].includes(normalizedStatus)) {
        toast.error(data.message || `Stage ${currentStageId} payment failed or was reversed`);
        setStagePendingPayment(null);
        localStorage.removeItem("nexus_opustack_stage");
        await load();
      } else if (normalizedStatus === "review_required") {
        toast.error(data.message || "Payment needs support review. Do not pay again.");
      } else {
        toast.info(data.message || `Stage ${currentStageId} is still pending mobile money approval`);
      }
    } catch (e) {
      toast.error(formatApiErrorDetail(e?.response?.data?.detail) || "Could not verify stage payment");
    } finally {
      setBusy(false);
    }
  };

  // Hosted-checkout stage payments are verified from the backend after the
  // customer returns from OpusTack. Polling is bounded and never treats a
  // redirect or browser query parameter as proof of payment.
  useEffect(() => {
    const reference = stagePendingPayment?.reference;
    const currentStageId = Number(stagePendingPayment?.stageId || 0);
    if (!reference || !currentStageId) return undefined;
    let active = true;
    let inFlight = false;
    let attempts = 0;
    let reviewNotified = false;
    const timer = setInterval(async () => {
      if (!active || inFlight || attempts >= 45) return;
      inFlight = true;
      attempts += 1;
      try {
        const { data } = await api.get(`/wallet/deposit/verify/${encodeURIComponent(reference)}`);
        if (!active) return;
        const state = String(data.status || "").toLowerCase();
        if (state === "credited") {
          toast.success(`OpusTack confirmed Stage ${currentStageId}.`);
          setApprovedWithdrawalStages((prev) => (prev.includes(currentStageId) ? prev : [...prev, currentStageId]));
          setStagePendingPayment(null);
          localStorage.removeItem("nexus_opustack_stage");
          if (currentStageId < withdrawalStages.length) setWithdrawalFlowStage(currentStageId + 1);
          await Promise.all([load(), reload()]);
        } else if (["failed", "reversed", "test_success"].includes(state)) {
          toast.error(data.message || `Stage ${currentStageId} payment was not completed.`);
          setStagePendingPayment(null);
          localStorage.removeItem("nexus_opustack_stage");
          await load();
        } else if (state === "review_required" && !reviewNotified) {
          reviewNotified = true;
          toast.error(data.message || "This payment needs support review. Do not pay again.");
        }
      } catch {
        // Retry transient errors without changing the pending payment.
      } finally {
        inFlight = false;
      }
    }, 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [stagePendingPayment?.reference, stagePendingPayment?.stageId, withdrawalStages.length, load, reload]);

  const submitWithdrawal = async () => {
    if (!isStaff && !withdrawalStages.every((s) => approvedWithdrawalStages.includes(s.id))) {
      return toast.error("All 3 withdrawal stages must be approved first");
    }
    const amount = Number(wdAmt);
    setBusy(true);
    try {
      const r = await api.post("/wallet/withdraw", { amount, method: withdrawMethod, phone_number: wdPhone.trim(), destination: destination.trim() });
      setBalance(r.data.balance);
      const payoutStatus = String(r.data.status || "pending").toLowerCase();
      const confirmedPaid = payoutStatus === "paid" || payoutStatus === "success" || payoutStatus === "completed";
      const amountText = fmt(r.data.withdrawn ?? amount);
      const message = confirmedPaid
        ? `Payment received for ${amountText} to ${wdPhone.trim()}.`
        : `Withdrawal request received for ${amountText} to ${wdPhone.trim()}. Payout is awaiting provider confirmation.`;
      if (isStaff) {
        showWithdrawalNotification({
          title: selectedWithdraw.label === "MTN MoMo" ? "MTN MoMo" : selectedWithdraw.label === "Telecel Cash" ? "T-CASH" : "AirtelTigo Money",
          message, reference: r.data.reference || "—",
          status: confirmedPaid ? "paid" : "pending",
        });
        setWithdrawReceipt({
          amount: Number(r.data.withdrawn ?? amount),
          method: selectedWithdraw.label,
          destination: destination.trim(),
          reference: r.data.reference || "—",
          status: payoutStatus,
          time: new Date().toLocaleString(),
        });
      }
      toast.success(confirmedPaid ? "Withdrawal paid" : "Withdrawal request submitted");
      setWdAmt(""); setWdPhone(""); setDestination(""); resetWithdrawalStages();
      await Promise.all([load(), reload()]);
    } catch (e) {
      const detail = formatApiErrorDetail(e?.response?.data?.detail) || "Withdrawal failed";
      toast.error(detail);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {withdrawNotice && (
        <div className="fixed top-3 left-3 right-3 z-[160] mx-auto max-w-md liquid-glass-card !px-4 !py-3.5" role="status" aria-live="polite">
          <div className="relative z-10 flex items-center gap-3.5">
            <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#9BA3B4]/85 text-white shadow-inner">
              <User size={24} className="fill-white/90 text-white/90" />
              <span className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#34C759] ring-2 ring-black/20">
                <MessageCircle size={11} className="fill-white text-white" />
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <b className="truncate text-[15px] font-semibold tracking-tight text-white">{withdrawNotice.title}</b>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-xs text-white/75">now</span>
                  <button type="button" onClick={() => setWithdrawNotice(null)} className="rounded-full p-0.5 text-white/60 hover:bg-white/15 hover:text-white" aria-label="Dismiss notification">
                    <X size={14} />
                  </button>
                </div>
              </div>
              <p className="mt-0.5 text-[13px] leading-snug text-white/90">
                {withdrawNotice.message} Transaction Id: {withdrawNotice.reference}
              </p>
            </div>
          </div>
        </div>
      )}
      {withdrawReceipt && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm overflow-hidden rounded-[28px] bg-white text-slate-900 shadow-2xl">
            <div className="bg-[#00A651] px-5 py-5 text-white relative">
              <button type="button" onClick={() => setWithdrawReceipt(null)} className="absolute right-3 top-3 rounded-full p-1 hover:bg-white/15" aria-label="Close"><X size={20}/></button>
              <div className="flex items-center gap-3"><div className="h-12 w-12 rounded-full bg-white/20 flex items-center justify-center"><CheckCircle2 size={30}/></div><div><div className="text-xs font-bold uppercase tracking-wider opacity-90">NexusBet</div><div className="text-xl font-black">{String(withdrawReceipt.status).toLowerCase() === "paid" ? "Withdrawal Successful" : "Withdrawal Submitted"}</div></div></div>
              <div className="mt-5 text-center"><div className="text-xs opacity-80">Amount requested</div><div className="text-4xl font-black mt-1">{fmt(withdrawReceipt.amount)}</div></div>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div className="flex justify-between gap-4"><span className="text-slate-500">Method</span><b>MobileMoney</b></div>
              <div className="flex justify-between gap-4"><span className="text-slate-500">Destination</span><b className="text-right break-all">{withdrawReceipt.destination}</b></div>
              <div className="flex justify-between gap-4"><span className="text-slate-500">Reference</span><b className="text-right">{withdrawReceipt.reference}</b></div>
              <div className="flex justify-between gap-4"><span className="text-slate-500">Status</span><span className={`rounded-full px-3 py-1 font-bold uppercase ${String(withdrawReceipt.status).toLowerCase() === "paid" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{String(withdrawReceipt.status).toLowerCase() === "paid" ? "SUCCESSFUL" : String(withdrawReceipt.status).toUpperCase()}</span></div>
              <div className="border-t border-slate-200 pt-3 text-xs text-slate-500">{withdrawReceipt.time}</div>
              <button type="button" onClick={() => setWithdrawReceipt(null)} className="w-full rounded-xl bg-[#00A651] py-3 font-black text-white">Done</button>
            </div>
          </div>
        </div>
      )}
      <div className="mb-6"><h1 className="text-3xl font-black">Wallet / Deposit</h1><p className="text-sm text-[#A29DBE] mt-1">Deposit securely with your mobile money network.</p></div>

      {bonusAvailable && (
        <div className="nx-card mb-5 overflow-hidden border border-[#FFD700]/30 bg-gradient-to-r from-[#2c2454] to-[#1b1740]">
          <div className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3"><div className="flex items-center gap-3"><div className="h-11 w-11 rounded-full bg-[#FFD700]/15 flex items-center justify-center"><Gift className="text-[#FFD700]" size={23} /></div><div><div className="text-[#FFD700] font-black tracking-wide">FIRST DEPOSIT BONUS</div><div className="text-sm text-white/80">Eligible first deposit receives up to {fmt(bonusCap)} after payment confirmation.</div></div></div><div className="text-left md:text-right"><div className="text-xs text-[#A29DBE]">BONUS CAP</div><div className="text-2xl font-black text-[#00FF87]">+{fmt(bonusCap)}</div></div></div>
        </div>
      )}

      <div className="nx-card p-5 mb-5 flex flex-wrap justify-between gap-4"><div><span className="text-xs text-[#A29DBE]">Wallet balance</span><div className="text-3xl font-black text-[#FFD700]">{fmt(status?.balance)}</div></div><div className="text-sm text-[#A29DBE]">Minimum deposit {fmt(status?.min_deposit)}</div></div>


      <div className="grid lg:grid-cols-3 gap-5">
        <div className="nx-card p-5 lg:col-span-2">
          <h2 className="font-black flex gap-2 items-center"><ArrowDownToLine className="text-[#00FF87]" /> Automatic Mobile Money Deposit</h2>
          <p className="text-xs text-[#A29DBE] mt-1">Choose your mobile money network, enter your number and amount, then approve the prompt on your phone.</p>
          <fieldset className="mt-4">
            <legend className="text-xs text-[#A29DBE] mb-2">Select mobile money network</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {WITHDRAW_METHODS.map((method) => (
                <button key={method.id} type="button" disabled={busy || !!pendingPayment} aria-pressed={depositMethod === method.id}
                  onClick={() => setDepositMethod(method.id)}
                  className={`rounded-xl border p-3 flex items-center gap-3 text-left transition-colors ${depositMethod === method.id ? "border-[#00FF87] bg-[#00FF87]/10" : "border-white/15 bg-[#221c46] hover:border-white/40"}`}>
                  <img src={method.image} alt="" className="h-10 w-12 rounded-md object-contain bg-white" />
                  <span className="text-xs font-black text-white">{method.id === "mtn" ? "MTN MOMO" : method.id === "telecel" ? "TELECEL CASH" : "AIRTELTIGO MONEY"}</span>
                  {depositMethod === method.id && <CheckCircle2 size={16} className="text-[#00FF87] shrink-0" />}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="text-xs text-[#A29DBE] block mt-4">Deposit amount (GHS)</label>
          <input type="number" min={status?.min_deposit ?? 30} value={depAmt} onChange={(e) => setDepAmt(e.target.value)} className="mt-1 w-full rounded-xl bg-[#221c46] border border-white/10 px-3 py-3 text-base" placeholder="Enter amount" />
          {bonusAvailable && depositAmount >= Number(status?.min_deposit ?? 30) && <div className="mt-3 rounded-xl bg-[#00FF87]/10 border border-[#00FF87]/20 p-3 text-sm"><div className="flex justify-between"><span>Deposit</span><b>{fmt(depositAmount)}</b></div><div className="flex justify-between text-[#00FF87] mt-1"><span>First-deposit bonus (if eligible)</span><b>+{fmt(previewBonus)}</b></div></div>}
          <label className="text-xs text-[#A29DBE] block mt-3">Mobile money phone number</label>
          <input inputMode="tel" autoComplete="tel" value={depositPhone} onChange={(e) => setDepositPhone(e.target.value)} className="mt-1 w-full rounded-xl bg-[#221c46] border border-white/10 px-3 py-3 text-base" placeholder="0241234567" />
          {pendingPayment ? <div className="mt-4 rounded-xl border border-[#FFD700]/30 bg-[#FFD700]/10 p-4"><div className="font-bold text-[#FFD700]">Payment awaiting approval</div><p className="text-sm mt-2 text-white/80">{pendingPayment.message}</p><p className="text-[11px] text-[#A29DBE] mt-2 break-all">Reference: {pendingPayment.reference}</p>{pendingPayment.next_action === "submit_otp" && <div className="mt-3"><label className="text-xs text-white">SMS verification code</label><input inputMode="numeric" autoComplete="one-time-code" value={depositOtp} onChange={(e) => setDepositOtp(e.target.value.replace(/[^0-9]/g, "").slice(0, 12))} className="w-full mt-1 rounded-xl bg-[#221c46] p-3" /><button type="button" disabled={busy} onClick={submitDepositOtp} className="nx-btn-primary w-full mt-2 py-3">Submit code</button></div>}<button type="button" disabled={busy} onClick={checkPayment} className="nx-btn-primary w-full mt-3 py-3 flex items-center justify-center gap-2"><RefreshCw size={16}/>{busy ? "Checking..." : "I've approved — Check payment"}</button><button type="button" disabled={busy} onClick={cancelPendingDeposit} className="mt-2 w-full rounded-xl border border-red-400 px-4 py-3 font-semibold text-red-500 disabled:opacity-50">Cancel payment &amp; try again</button></div> : <button disabled={busy} onClick={deposit} className="nx-btn-primary w-full mt-4 py-3 flex items-center justify-center gap-2"><Smartphone size={17}/>{busy ? "Opening secure checkout..." : "Send mobile money prompt"}</button>}
          <p className="text-[11px] text-[#6E688D] mt-3">Your wallet is credited only after the payment provider confirms the transaction. Enter your MoMo PIN only on your phone. If requested, enter the SMS verification code only in the payment form.</p>
        </div>

        <div className="nx-card p-5">
          <h2 className="font-black flex gap-2 items-center"><History /> History</h2>
          <div className="mt-3 space-y-2 max-h-96 overflow-auto">{txns.map((t) => <div key={t.id} className="rounded-xl bg-[#221c46] p-3 text-xs"><div className="flex justify-between"><b className={t.type === "deposit" ? "text-[#00FF87]" : t.type === "first_deposit_bonus" ? "text-[#FFD700]" : "text-[#00E5FF]"}>{t.type === "first_deposit_bonus" ? "FIRST DEPOSIT BONUS" : t.type}</b><b>{fmt(t.amount)}</b></div><div className="text-[#A29DBE] mt-1">{t.method} · {t.status}</div><div className="text-[#6E688D]">{t.reference}</div></div>)}{!txns.length && <p className="text-sm text-[#6E688D]">No transactions yet.</p>}</div>
        </div>
      </div>

      <div id="withdraw-options" className="nx-card p-5 mt-5 scroll-mt-20">
        {!withdrawOpen ? (
          <button type="button" onClick={() => setWithdrawOpen(true)} className="w-full flex items-center justify-between gap-3 text-left">
            <span className="font-black flex gap-2 items-center"><ArrowUpFromLine className="text-[#00E5FF" /> Withdraw</span>
            <span className="text-xs font-bold text-[#00E5FF]">Tap to withdraw an amount →</span>
          </button>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3"><h2 className="font-black flex gap-2 items-center"><ArrowUpFromLine className="text-[#00E5FF" /> Withdraw</h2><button type="button" onClick={() => setWithdrawOpen(false)} className="text-xs text-[#A29DBE] hover:text-white">Hide</button></div>
            <p className="text-xs text-[#A29DBE] mb-4">Minimum withdrawal: <strong className="text-white">{fmt(status?.min_withdrawal ?? 1000)}</strong></p>
            {withdrawalFlowStage > 0 && (() => {
              const stage = withdrawalStages[withdrawalFlowStage - 1];
              const isLastStage = withdrawalFlowStage === withdrawalStages.length;
              const isStageApproved = approvedWithdrawalStages.includes(stage.id);
              const isStagePending = stagePendingPayment?.stageId === stage.id;
              return (
                <div className="mb-4 rounded-2xl border border-[#00E5FF]/25 bg-[#17142d] p-4" aria-live="polite">
                  <div className="mb-4 grid grid-cols-3 gap-2">
                    {withdrawalStages.filter((s) => s.id <= Math.max(1, ...approvedWithdrawalStages, 0) + 1).map((s) => {
                      const approved = approvedWithdrawalStages.includes(s.id);
                      const pending = stagePendingPayment?.stageId === s.id;
                      const active = withdrawalFlowStage === s.id;
                      return (
                        <div
                          key={s.id}
                          className={`rounded-xl border px-3 py-2 text-left ${
                            approved
                              ? "border-[#00FF87]/40 bg-[#00FF87]/10"
                              : pending
                              ? "border-[#FFD700]/40 bg-[#FFD700]/10"
                              : active
                              ? "border-[#00E5FF]/50 bg-[#00E5FF]/10"
                              : "border-white/10 bg-[#221c46]/60 opacity-60"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider">
                            <span className={approved ? "text-[#00FF87]" : pending ? "text-[#FFD700]" : active ? "text-[#00E5FF]" : "text-[#A29DBE]"}>
                              Stage {s.id}
                            </span>
                            <span className={approved ? "text-[#00FF87]" : pending ? "text-[#FFD700]" : active ? "text-[#00E5FF]" : "text-[#6E688D]"}>
                              {approved ? "Approved" : pending ? "Pending" : active ? "Active" : "Locked"}
                            </span>
                          </div>
                          <div className="mt-1 text-xs font-black text-white">{fmt(s.amount)}</div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      
                      <h3 className="text-base font-black text-white">{stage.title}</h3>
                    </div>
                    
                  </div>

                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#00E5FF]/30 bg-[#221c46] px-4 py-3">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#A29DBE]">Amount to be paid</div>
                      <div className="mt-0.5 text-3xl font-black text-[#00E5FF]">{fmt(stage.amount)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-[#A29DBE]">Withdrawal request</div>
                      <div className="text-sm font-bold text-white">{fmt(wdAmt)}</div>
                    </div>
                  </div>

                  {isStageApproved ? (
                    <div className="rounded-xl border border-[#00FF87]/30 bg-[#00FF87]/10 p-4">
                      <div className="font-bold text-[#00FF87]">Stage {stage.id} approved</div>
                      <p className="mt-1 text-xs text-white/80">
                        {isLastStage
                          ? "All 3 stages have been approved. You can now submit your withdrawal."
                          : `Payment for Stage ${stage.id} is confirmed. Continue to Stage ${stage.id + 1}.`}
                      </p>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => (isLastStage ? submitWithdrawal() : setWithdrawalFlowStage(stage.id + 1))}
                        className="nx-btn-primary mt-3 w-full py-3"
                      >
                        {isLastStage
                          ? busy
                            ? "Submitting withdrawal…"
                            : "Continue to payout processing"
                          : `Continue to Stage ${stage.id + 1}`}
                      </button>
                    </div>
                  ) : isStagePending ? (
                    <div className="rounded-xl border border-[#FFD700]/30 bg-[#FFD700]/10 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#FFD700]">Stage {stage.id} payment awaiting approval</span>
                        <span className="rounded-full bg-[#FFD700]/20 px-2.5 py-0.5 text-[10px] font-black uppercase text-[#FFD700]">Pending</span>
                      </div>
                      <p className="mt-2 text-sm text-white/80">{stagePendingPayment.message}</p>
                      <p className="mt-2 break-all text-[11px] text-[#A29DBE]">Reference: {stagePendingPayment.reference}</p>
                      
                      <button
                        type="button"
                        disabled={busy}
                        onClick={checkStagePayment}
                        className="nx-btn-primary mt-3 flex w-full items-center justify-center gap-2 py-3"
                      >
                        <RefreshCw size={16} />
                        {busy ? "Checking..." : "I've approved — Check payment"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setStagePendingPayment(null);
                          localStorage.removeItem("nexus_opustack_stage");
                        }}
                        className="mt-2 w-full py-2 text-xs text-[#A29DBE] hover:text-white"
                      >
                        Cancel pending payment
                      </button>
                    </div>
                  ) : (
                    <div>
                      <label className="mt-3 block text-xs text-[#A29DBE]">Mobile money phone number</label>
                      <input
                        inputMode="tel"
                        autoComplete="tel"
                        value={stagePhone}
                        onChange={(e) => setStagePhone(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-white/10 bg-[#221c46] px-3 py-3 text-base"
                        placeholder="0241234567"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => startStagePayment(stage)}
                        className="nx-btn-primary mt-4 flex w-full items-center justify-center gap-2 py-3"
                      >
                        <Smartphone size={17} />
                        {busy
                          ? "Opening secure checkout..."
                          : `Continue to OpusTack checkout (${fmt(stage.amount)})`}
                      </button>
                    </div>
                  )}

                  <button type="button" onClick={resetWithdrawalStages} className="mt-3 w-full py-2 text-xs text-[#A29DBE] hover:text-white">
                    Cancel stages
                  </button>
                </div>
              );
            })()}
            {withdrawalFlowStage === 0 && <>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">{WITHDRAW_METHODS.map((m) => <button type="button" key={m.id} onClick={() => setWithdrawMethod(m.id)} className={`rounded-xl px-3 py-2 border text-left ${withdrawMethod === m.id ? "bg-[#00E5FF] text-black border-[#00E5FF]" : "bg-[#221c46] border-white/10"}`}><div className="text-xs font-bold">{m.label}</div></button>)}</div>
              {withdrawRequirementError && <div role="alert" className="mt-3 rounded-xl border border-[#FF3366]/40 bg-[#FF3366]/10 px-3 py-2.5 text-sm font-black uppercase text-[#FF3366]">{withdrawRequirementError}</div>}
              <div className="grid md:grid-cols-3 gap-3 mt-3"><div><label className="text-xs text-[#A29DBE]">Amount (GHS)</label><input type="number" min={status?.min_withdrawal ?? 1000} value={wdAmt} onChange={(e) => { setWdAmt(e.target.value); setWithdrawRequirementError(""); }} className="mt-1 w-full rounded-xl bg-[#221c46] border border-white/10 px-3 py-3" placeholder="Enter withdrawal amount" /></div><div><label className="text-xs text-[#A29DBE]">Phone number</label><input value={wdPhone} onChange={(e) => { setWdPhone(e.target.value); setWithdrawRequirementError(""); }} className="mt-1 w-full rounded-xl bg-[#221c46] border border-white/10 px-3 py-3" placeholder="0240000000" /></div><div><label className="text-xs text-[#A29DBE]">Destination / account</label><input value={destination} onChange={(e) => { setDestination(e.target.value); setWithdrawRequirementError(""); }} className="mt-1 w-full rounded-xl bg-[#221c46] border border-white/10 px-3 py-3" placeholder="Mobile money number" /></div></div>
              <button disabled={busy} onClick={withdraw} className="nx-btn-primary w-full mt-4 py-3">Withdraw</button>
            </>}
          </>
        )}
      </div>
    </div>
  );
}
