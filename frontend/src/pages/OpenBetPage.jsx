import React, { useEffect, useMemo, useState } from "react";
import { Trophy, RefreshCw, Trash2, Ticket, History, Radio, Wallet, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiErrorDetail } from "@/lib/api";

const money = (v) => `GHC ${Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const marketLabel = (m, s) => m === "match_result" ? ({ home: "Home", draw: "Draw", away: "Away" }[s] || s) : m === "double_chance" ? (s === "dc_team_1" ? "Double chance 1X" : "Double chance X2") : m === "correct_score" ? `Correct score ${s}` : m === "goals_over_under" ? `${s.startsWith("over_") ? "Over" : "Under"} ${s.split("_")[1]}` : m === "both_teams_score" ? (s === "yes" ? "Both teams to score — Yes" : "Both teams to score — No") : m === "first_half_result" ? `First half ${s}` : m === "team_goals" ? `${s.split("_")[0]} team ${s.split("_")[1]} ${s.split("_")[2]}` : m === "odd_even" ? `Total goals ${s}` : m === "win_either_half" ? `${s} to win either half` : `Market ${m || "selection"}`;
const isSettled = (t) => ["won", "lost", "void", "cancelled", "cashed_out", "cashout"].includes(String(t.status || "").toLowerCase());

export default function OpenBetPage() {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("open");
  const [openFilter, setOpenFilter] = useState("all");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [refreshing, setRefreshing] = useState(false);

  const load = async (quiet = false) => {
    if (!quiet) setRefreshing(true);
    try {
      const r = await api.get("/tickets");
      setTickets(Array.isArray(r.data) ? r.data : []);
    } catch (e) {
      toast.error(formatApiErrorDetail(e?.response?.data?.detail) || "Unable to load your bets");
    } finally { setLoading(false); setRefreshing(false); }
  };
  useEffect(() => {
    load(true);
    const timer = setInterval(() => load(true), 5000);
    return () => clearInterval(timer);
  }, []);

  const open = useMemo(() => tickets.filter((t) => !isSettled(t) && ["open", "active", "pending", "live"].includes(String(t.status || "").toLowerCase())), [tickets]);
  const history = useMemo(() => tickets.filter(isSettled), [tickets]);
  const won = history.filter((t) => ["won"].includes(String(t.status).toLowerCase()));
  const lost = history.filter((t) => ["lost"].includes(String(t.status).toLowerCase()));
  const cashed = history.filter((t) => ["cashed_out", "cashout"].includes(String(t.status).toLowerCase()));
  const visibleOpen = open.filter((t) => openFilter === "all" || (openFilter === "cashout" ? Boolean(t.cashout_available || t.cash_out_available) : (t.selections || []).some((s) => ["live", "halftime", "ht", "half_time"].includes(String(s.event_status || "").toLowerCase()))));
  const visibleHistory = history.filter((t) => historyFilter === "all" || (historyFilter === "won" ? t.status === "won" : historyFilter === "lost" ? t.status === "lost" : ["cashed_out", "cashout"].includes(String(t.status).toLowerCase())));

  const deleteOne = async (ticket) => {
    if (!window.confirm("Delete this settled bet from your history? Wallet and transaction audit records will remain unchanged.")) return;
    try { await api.delete(`/tickets/${encodeURIComponent(ticket.id)}`); setTickets((rows) => rows.filter((x) => x.id !== ticket.id)); toast.success("Settled bet removed from history"); }
    catch (e) { toast.error(formatApiErrorDetail(e?.response?.data?.detail) || "Could not delete settled bet"); }
  };
  const clearHistory = async () => {
    if (!history.length || !window.confirm("Clear all settled bets from your history? Open bets and wallet records will remain unchanged.")) return;
    try { await api.delete("/tickets/history"); setTickets((rows) => rows.filter((x) => !isSettled(x))); toast.success("Bet history cleared"); }
    catch (e) { toast.error(formatApiErrorDetail(e?.response?.data?.detail) || "Could not clear bet history"); }
  };

  const TicketCard = ({ ticket, settled }) => {
    const dateValue = ticket.settled_at || ticket.updated_at || ticket.created_at;
    const date = dateValue ? new Date(dateValue) : null;
    return <article key={ticket.id} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm text-slate-900">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="min-w-0"><div className="font-bold">{ticket.bet_type || ((ticket.selections || []).length > 1 ? "Multiple" : "Single")}</div><div className="mt-1 text-xs text-slate-500">{ticket.verify_code || ticket.booking_code || "Ticket"}{date && !Number.isNaN(date.getTime()) ? ` · ${date.toLocaleString()}` : ""}</div></div>
        {String(ticket.status).toLowerCase() === "won" ? <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700"><CheckCircle2 size={17} aria-hidden="true"/>Won</span> : <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold uppercase ${ticket.status === "lost" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600"}`}>{ticket.status}</span>}
      </div>
      <div className="space-y-2 py-3">{(ticket.selections || []).map((selection, index) => <div key={`${selection.event_id}-${index}`} className="rounded-xl bg-slate-50 p-3">
        <div className="flex items-center gap-2 text-sm">{settled && String(ticket.status).toLowerCase()==="won" && <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white"><span className="text-sm font-black leading-none">✓</span></span>}<div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2"><span className="truncate font-semibold">{selection.home || "Home"}</span><span className="text-[10px] text-slate-400">VS</span><span className="truncate text-right font-semibold">{selection.away || "Away"}</span></div></div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500"><span>{marketLabel(selection.market, selection.selection)}</span><span className="font-mono font-bold text-cyan-800">@ {Number(selection.odds || 0).toFixed(2)}</span></div>
        {selection.kickoff_at && (() => {
          const kickoff = new Date(selection.kickoff_at);
          return !Number.isNaN(kickoff.getTime()) ? <div className="mt-1 text-[11px] font-medium text-slate-500">Kick-off: {kickoff.toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</div> : null;
        })()}
        {selection.event_status && (() => {
          const phase = String(selection.event_status).toLowerCase();
          const live = phase === "live";
          const halftime = phase === "halftime" || phase === "ht" || phase === "half_time";
          const minute = Number(selection.minute);
          const minuteLabel = Number.isFinite(minute) && minute > 0 ? ` · ${minute}'` : "";
          return <div className={`mt-1 text-[11px] font-semibold ${live || halftime ? "text-emerald-600" : "text-slate-500"}`}>
            {halftime ? `Half Time${minuteLabel}` : live ? `Live${minuteLabel}` : phase.toUpperCase()}
            {selection.score ? ` · ${selection.score.home ?? 0}:${selection.score.away ?? 0}` : ""}
          </div>;
        })()}
      </div>)}</div>
      <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-3 text-sm"><div><span className="block text-xs text-slate-500">Stake</span><b className="tabular-nums">{money(ticket.stake)}</b></div><div><span className="block text-xs text-slate-500">Total odds</span><b className="font-mono">{Number(ticket.total_odds || 1).toFixed(2)}</b></div><div><span className="block text-xs text-slate-500">{settled ? "Payout" : "Potential win"}</span><b className="tabular-nums text-emerald-700">{money(settled ? ticket.payout : ticket.potential_win)}</b></div></div>
      {settled && String(ticket.status).toLowerCase() === "won" && <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("nexus:ticket-won", { detail: { ...ticket, ticket_id: ticket.id, verification_timestamp: ticket.settled_at || ticket.created_at } }))} className="mt-3 w-full rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-black text-emerald-800"><CheckCircle2 size={16} className="mr-2 inline"/>View Congratulations</button>}
      {settled && <div className="mt-3 flex justify-end"><button type="button" onClick={() => deleteOne(ticket)} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600"><Trash2 size={13} className="mr-1 inline"/>Delete history item</button></div>}
      {!settled && <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-3"><div><b className="block text-xs font-black text-amber-800">Cashout Unavailable</b><span className="mt-1 block text-[11px] text-amber-700">Cashout offers will appear when verified live pricing is available.</span></div><span className="shrink-0 rounded-lg bg-amber-100 px-3 py-2 text-xs font-black text-amber-800">Unavailable</span></div>}
    </article>;
  };

  return <section className="space-y-5 text-slate-900">
    <div className="flex items-center justify-between gap-3"><div><h1 className="text-2xl sm:text-3xl font-black">{tab === "open" ? "My bets" : "Bet History"}</h1><p className="mt-1 text-sm text-slate-500">Track active tickets and review settled results.</p></div><button type="button" onClick={() => load()} disabled={refreshing} aria-label="Refresh bets" className="rounded-xl border border-slate-200 bg-white p-3 text-slate-600"><RefreshCw size={18} className={refreshing ? "animate-spin" : ""}/></button></div>
    <div className="flex border-b border-slate-200"><button type="button" onClick={() => setTab("open")} className={`min-w-0 flex-1 border-b-[3px] px-4 py-3 text-sm font-bold ${tab === "open" ? "border-cyan-700 text-slate-900" : "border-transparent text-slate-500"}`}><Ticket size={16} className="mr-2 inline"/>Open ({open.length})</button><button type="button" onClick={() => setTab("history")} className={`min-w-0 flex-1 border-b-[3px] px-4 py-3 text-sm font-bold ${tab === "history" ? "border-cyan-700 text-slate-900" : "border-transparent text-slate-500"}`}><History size={16} className="mr-2 inline"/>History ({history.length})</button></div>
    {tab === "open" ? <><div className="flex gap-2 overflow-x-auto pb-1">{[{id:"all",label:"All"},{id:"cashout",label:"Cash out available"},{id:"live",label:"Live"}].map((f) => <button key={f.id} type="button" onClick={() => setOpenFilter(f.id)} className={`shrink-0 rounded-xl border px-4 py-2.5 text-sm font-semibold ${openFilter === f.id ? "border-cyan-800 bg-cyan-800 text-white" : "border-slate-200 bg-white text-slate-600"}`}>{f.label}</button>)}</div>{loading ? <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">Loading your bets…</div> : visibleOpen.length ? <div className="space-y-3">{visibleOpen.map((ticket) => <TicketCard key={ticket.id} ticket={ticket} settled={false}/>)}</div> : <div className="rounded-2xl border border-slate-200 bg-white px-5 py-16 text-center"><Radio size={25} className="mx-auto mb-3 text-slate-400"/><p className="font-semibold">{openFilter === "cashout" ? "No cash out offers available" : openFilter === "live" ? "No live bets here." : "No open bets here."}</p><p className="mt-2 text-sm text-slate-500">Your active tickets will appear here after you place a bet.</p></div>}</>
      : <><div className="flex gap-2 overflow-x-auto pb-1">{[{id:"all",label:`All (${history.length})`},{id:"won",label:`Won (${won.length})`},{id:"lost",label:`Lost (${lost.length})`},{id:"cashed",label:`Cashed out (${cashed.length})`}].map((f) => <button key={f.id} type="button" onClick={() => setHistoryFilter(f.id)} className={`shrink-0 rounded-xl border px-4 py-2.5 text-sm font-semibold ${historyFilter === f.id ? "border-cyan-800 bg-cyan-800 text-white" : "border-slate-200 bg-white text-slate-600"}`}>{f.label}</button>)}</div>{history.length > 0 && <div className="flex justify-end"><button type="button" onClick={clearHistory} className="text-xs font-semibold text-rose-600">Clear settled history</button></div>}{loading ? <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">Loading history…</div> : visibleHistory.length ? <div className="space-y-3">{visibleHistory.map((ticket) => <TicketCard key={ticket.id} ticket={ticket} settled/>)}</div> : <div className="rounded-2xl border border-slate-200 bg-white px-5 py-16 text-center"><Trophy size={25} className="mx-auto mb-3 text-slate-400"/><p className="font-semibold">No tickets here yet.</p><p className="mt-2 text-sm text-slate-500">Settled tickets will appear here when matches finish.</p></div>}</>}
    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("nexus:go-wallet"))} className="inline-flex items-center gap-2 text-sm font-semibold text-cyan-800"><Wallet size={16}/> Deposit funds</button>
  </section>;
}
