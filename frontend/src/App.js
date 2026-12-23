import React, { useEffect, useState } from "react";
import "@/App.css";
import { Toaster } from "sonner";
import { motion } from "framer-motion";
import { Zap, TrendingUp, Wallet, ArrowRight, Home, Radio, Trophy, Activity, CalendarDays, Timer, Globe2, Flag, CircleDot, TicketCheck, LogOut, Gift, Bell, ShieldCheck, Settings, Headset, Flame, History, UserRound, CircleHelp, ArrowUpFromLine } from "lucide-react";

import { AuthProvider, useAuth } from "@/context/AuthContext";
import Navbar from "@/components/Navbar";
import AuthModal from "@/components/AuthModal";
import TicketTools, { BookingCodeLoader } from "@/components/TicketTools";
import SportsPage from "@/pages/SportsPage";
import LiveSports from "@/components/LiveSports";
import CashierPage from "@/pages/CashierPage";
import AdminPage from "@/pages/AdminPage";
import MyBetsPage from "@/pages/MyBetsPage";
import OpenBetPage from "@/pages/OpenBetPage";
import TicketVerificationModal from "@/components/TicketVerificationModal";
import HomeFooter from "@/components/HomeFooter";

const SPORTS_BG = "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=1800&q=80";

function Landing({ onSignup, onLogin }) {
  const features = [
    { icon: TrendingUp, title: "Sports Information", desc: "Browse sports information across football, basketball, tennis and virtual sports." },
    { icon: Wallet, title: "Wallet & Cashier", desc: "Track demo deposits, withdrawals and transaction reviews." },
  ];
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <section className="relative overflow-hidden rounded-3xl nx-card mt-6 mb-10">
        <img src={SPORTS_BG} alt="" className="absolute inset-0 w-full h-full object-cover opacity-25" />
        <div className="absolute inset-0" style={{ background: "linear-gradient(120deg,#0F0C20 20%,rgba(15,12,32,0.5) 100%)" }} />
        <div className="relative px-6 sm:px-12 py-16 sm:py-24 max-w-2xl">
          <motion.span
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#00E5FF] bg-[#00E5FF]/10 border border-[#00E5FF]/30 rounded-full px-3 py-1"
          >
            <Zap size={13} fill="#00E5FF" /> NexusBet Sports Hub
          </motion.span>
          <motion.h1
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
            className="font-display text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight mt-5 leading-[1.05]"
          >
            Explore <span className="text-[#00E5FF]" style={{ textShadow: "0 0 30px rgba(0,229,255,0.5)" }}>sports information</span> with <span className="text-[#FFD700]">NexusBet</span>.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }}
            className="text-[#A29DBE] text-base sm:text-lg mt-4 max-w-lg"
          >
            Explore football, basketball, tennis and virtual sports information with NexusBet.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }}
            className="flex flex-wrap gap-3 mt-8"
          >
            <button data-testid="landing-signup-button" onClick={onSignup} className="nx-btn-primary px-7 py-3.5 text-base flex items-center gap-2">
              Get started <ArrowRight size={18} />
            </button>
            <button data-testid="landing-login-button" onClick={onLogin} className="px-7 py-3.5 rounded-xl font-semibold border border-[#00E5FF]/30 text-[#F0EEF9] hover:border-[#00E5FF] hover:text-[#00E5FF] transition-colors">
              Log in
            </button>
          </motion.div>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-16">
        {features.map((f, i) => {
          const Icon = f.icon;
          return (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 * i }}
              className="nx-card p-6"
            >
              <div className="w-12 h-12 rounded-xl bg-[#00E5FF]/10 flex items-center justify-center mb-4 border border-[#00E5FF]/20">
                <Icon size={24} className="text-[#00E5FF]" />
              </div>
              <h3 className="font-display font-bold text-lg">{f.title}</h3>
              <p className="text-[#A29DBE] text-sm mt-1.5">{f.desc}</p>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function Shell() {
  const { user, ready, setUser, logout } = useAuth();
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get("payment") === "opustack" ? "cashier" : "sports");
  const [section, setSection] = useState("home");
  const [teamSearch, setTeamSearch] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState("signup");
  const [verifyTicketOpen, setVerifyTicketOpen] = useState(false);
  const [ticketVerification, setTicketVerification] = useState(null);
  const [accountInfo, setAccountInfo] = useState(null);
  const [balanceVisible, setBalanceVisible] = useState(true);
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref) { setAuthMode("signup"); setAuthOpen(true); }
  }, []);

  useEffect(() => {
    const syncBalance = (event) => {
      if (event.detail != null) setUser((u) => u ? { ...u, balance: event.detail, demo_balance: event.detail } : u);
    };
    window.addEventListener("nexus:balance-updated", syncBalance);
    return () => window.removeEventListener("nexus:balance-updated", syncBalance);
  }, [setUser]);
  const [winnerTicket, setWinnerTicket] = useState(null);
  useEffect(() => {
    const fn=()=>setTab("cashier");
    const withdraw=()=>setTab("cashier-withdraw");
    const load=()=>setTab("sports");
    const openBets=()=>setTab("my-bets");
    const openLive=()=>{setSection("live");setTab("sports")};
    const openToday=()=>{setSection("today-matches");setTab("sports")};
    const openHome=()=>{setSection("home");setTab("sports")};
    const footerAction=(event)=>{const action=event?.detail;if(action==="deposit")setTab("cashier");else if(action==="my-bets")setTab("my-bets");else if(action==="load-code")setTab("slip");else if(action==="how-to-play")setAccountInfo("How to play");else if(action==="terms"||action==="privacy")setAccountInfo(action==="terms"?"Terms and conditions":"Privacy policy")};
    const verify=(event)=>{ setTicketVerification(event?.detail || null); setWinnerTicket(null); setVerifyTicketOpen(true); };
    const won=(event)=>{ if (event.detail) { setWinnerTicket(event.detail); setTicketVerification(null); setVerifyTicketOpen(true); } };
    const verificationResult=(event)=>{ setWinnerTicket(null); setTicketVerification(event.detail || null); setVerifyTicketOpen(true); };
    window.addEventListener("nexus:go-wallet",fn);
    window.addEventListener("nexus:go-withdraw",withdraw);
    window.addEventListener("nexus:load-ticket",load);
    window.addEventListener("nexus:open-bets",openBets);
    window.addEventListener("nexus:open-live",openLive);
    window.addEventListener("nexus:open-today",openToday);
    window.addEventListener("nexus:open-home",openHome);
    window.addEventListener("nexus:footer-action",footerAction);
    window.addEventListener("nexus:verify-ticket",verify);
    window.addEventListener("nexus:ticket-won",won);
    window.addEventListener("nexus:ticket-verification-result",verificationResult);
    return()=>{
      window.removeEventListener("nexus:go-wallet",fn);
      window.removeEventListener("nexus:go-withdraw",withdraw);
      window.removeEventListener("nexus:load-ticket",load);
      window.removeEventListener("nexus:open-bets",openBets);
      window.removeEventListener("nexus:open-live",openLive);
      window.removeEventListener("nexus:open-today",openToday);
      window.removeEventListener("nexus:open-home",openHome);
      window.removeEventListener("nexus:footer-action",footerAction);
      window.removeEventListener("nexus:verify-ticket",verify);
      window.removeEventListener("nexus:ticket-won",won);
      window.removeEventListener("nexus:ticket-verification-result",verificationResult);
    };
  }, []);

  const openAuth = (mode) => { setAuthMode(mode); setAuthOpen(true); };
  const isAuthed = user && typeof user === "object";

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Zap size={40} className="text-[#00E5FF] animate-pulse" fill="#00E5FF" />
      </div>
    );
  }

  return (
    <div className="App min-h-screen">
      <Navbar tab={tab} setTab={setTab} section={section} setSection={setSection} onLogin={() => openAuth("login")} onSignup={() => openAuth("signup")} onTeamSearch={setTeamSearch} />

      {!isAuthed ? (
        <Landing onSignup={() => openAuth("signup")} onLogin={() => openAuth("login")} />
      ) : (
        <main className="nx-app-main w-full max-w-none px-3 sm:px-6 lg:px-8 pt-4 pb-28">
          {tab === "az-menu" && <>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mb-3 text-xs sm:text-sm font-bold">
              {[{label:"Home",key:"home",Icon:Home},{label:"Live score update",key:"live-score-update",Icon:Radio},{label:"Sports",key:"sports",Icon:Trophy},{label:"Real-world odds",key:"real-world-odds",Icon:Activity},{label:"Today matches",key:"today-matches",Icon:CalendarDays},{label:"Countdown",key:"countdown",Icon:Timer},{label:"Leagues",key:"leagues",Icon:Globe2},{label:"Countries",key:"countries",Icon:Flag}].map(({label,key,Icon}) => <button type="button" key={label} onClick={() => { setSection(key); setTab("sports"); }} className={`min-w-0 rounded-xl border px-3 py-3 flex items-center gap-2 text-left transition-colors ${section === key ? "border-[#00E5FF] bg-[#00E5FF]/10 text-[#00E5FF]" : "border-white/10 bg-white/[0.03] text-[#A29DBE] hover:border-[#00E5FF] hover:text-[#00E5FF]"}`} aria-label={`Open ${label}`}><Icon size={18} className="shrink-0"/><span>{label}</span></button>)}
              <TicketTools compact/>
              <BookingCodeLoader compact/>
            </div>
          </>}
          {tab === "my-bets" || tab === "open-bets" ? <OpenBetPage />
          : tab === "slip" ? <MyBetsPage />
          : tab === "sports" || tab === "live" || tab === "az-menu" ? (section === "real-world-odds" ? <LiveSports /> : <SportsPage activeSection={section} teamSearch={teamSearch} onResetSection={() => setSection("home")} />)
          : tab === "cashier" ? <CashierPage />
          : tab === "cashier-withdraw" ? <CashierPage focusSection="withdraw" />
          : tab === "admin" && ["super_admin", "admin", "sub_admin"].includes(user.role) ? <AdminPage />
          : tab === "games" ? <section className="nx-card min-h-[55vh] flex flex-col items-center justify-center text-center p-8"><div className="w-16 h-16 rounded-2xl bg-[#00a8c6]/10 border border-[#00a8c6]/30 flex items-center justify-center mb-4"><Zap size={34} className="text-[#00a8c6]"/></div><h1 className="text-2xl sm:text-3xl font-black">Updated Games coming soon 🔜</h1><p className="mt-2 text-sm text-[#64748b] max-w-md">We’re preparing the next set of games for NexusPro. Check back soon for updates.</p></section>
          : tab === "me" ? <section className="max-w-3xl mx-auto space-y-4"><button onClick={() => setTab("cashier-withdraw")} className="w-full nx-card p-4 flex items-center gap-3 text-left border border-[#00E5FF]/40 bg-[#00E5FF]/[0.07] hover:bg-[#00E5FF]/[0.12]"><span className="h-10 w-10 rounded-xl bg-[#00E5FF]/15 text-[#00E5FF] flex items-center justify-center"><ArrowUpFromLine size={21}/></span><span className="min-w-0 flex-1"><b className="block">Withdraw</b><span className="text-xs text-[#A29DBE]">Choose a withdrawal method and request payout</span></span><ArrowRight size={18} className="text-[#00E5FF]"/></button><div className="nx-card p-5"><div className="text-xs uppercase tracking-widest font-black text-[#00E5FF]">My account</div><h1 className="text-2xl font-black mt-1">{user.name || user.full_name || user.email || "NexusBet Member"}</h1><p className="text-sm text-[#A29DBE] mt-1">Manage your activity, account details and support options.</p><button onClick={() => setTab("cashier")} className="mt-4 w-full rounded-xl border border-[#FFD700]/30 bg-[#FFD700]/10 p-4 text-left"><span className="text-xs text-[#A29DBE]">User total balance</span><b className="block text-2xl text-[#FFD700]">{balanceVisible ? `GH₵${Number(user.balance || 0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}` : "GH₵••••••"}</b><button type="button" onClick={(e)=>{e.stopPropagation();setBalanceVisible(v=>!v)}} className="mt-2 text-xs font-semibold text-[#0e7490]">{balanceVisible ? "Hide balance" : "Show balance"}</button><span className="block text-xs text-[#00E5FF]">Tap to open Wallet / Deposit</span></button></div><div className="grid grid-cols-2 gap-3"><button type="button" onClick={()=>setAccountInfo("Loyalty rewards")} className="nx-card p-4 text-left"><Trophy size={20} className="text-cyan-800"/><b className="mt-2 block">Loyalty rewards</b><span className="mt-1 block text-xs text-slate-500">Potential reward · GH₵{Number(user.loyalty_reward || 0).toFixed(2)}</span></button><button type="button" onClick={()=>setTab("cashier")} className="nx-card p-4 text-left"><Wallet size={20} className="text-cyan-800"/><b className="mt-2 block">Transactions</b><span className="mt-1 block text-xs text-slate-500">View deposits and withdrawals</span></button></div><div className="nx-card p-5"><h2 className="font-black mb-3">Activity</h2><div className="grid grid-cols-1 sm:grid-cols-2 gap-2"><button onClick={() => setTab("my-bets")} className="me-link"><History size={18}/> Bet history <span className="text-xs text-[#A29DBE]">Review your previous bets</span></button><button type="button" onClick={() => setAccountInfo("Daily streaks")} className="me-link"><Flame size={18}/> Daily streaks <span className="text-xs text-[#A29DBE]">Keep your activity going</span></button><button type="button" onClick={() => setAccountInfo("Gifts and rewards")} className="me-link"><Gift size={18}/> Gifts <span className="text-xs text-[#A29DBE]">Promotions and rewards</span></button><button type="button" onClick={() => setAccountInfo("Notifications")} className="me-link"><Bell size={18}/> Notifications <span className="text-xs text-[#A29DBE]">Important account updates</span></button></div></div>{["super_admin", "admin", "sub_admin"].includes(user.role) && <button type="button" onClick={() => setTab("admin")} className="w-full nx-card p-4 flex items-center gap-3 text-left"><ShieldCheck size={20} className="text-cyan-800"/><span className="flex-1 font-bold">Staff & Referral Console</span><ArrowRight size={17}/></button>}<div className="nx-card p-5"><h2 className="font-black mb-3">Account information</h2><div className="grid grid-cols-1 sm:grid-cols-2 gap-2"><button type="button" onClick={() => setAccountInfo("Personal details")} className="me-link"><UserRound size={18}/> Personal details <span className="text-xs text-[#A29DBE]">View your registered profile</span></button><button type="button" onClick={() => setAccountInfo("Safety and security")} className="me-link"><ShieldCheck size={18}/> Safety & security <span className="text-xs text-[#A29DBE]">Keep your account protected</span></button><button type="button" onClick={() => setAccountInfo("Account settings")} className="me-link"><Settings size={18}/> Account settings <span className="text-xs text-[#A29DBE]">Review your profile details</span></button><button type="button" onClick={() => setAccountInfo("Customer service")} className="me-link"><Headset size={18}/> Customer support <span className="text-xs text-[#A29DBE]">Get help with your account</span></button><button type="button" onClick={() => setAccountInfo("How to play")} className="me-link"><CircleHelp size={18}/> NexusPro Help <span className="text-xs text-[#A29DBE]">Responsible betting and guidance</span></button></div></div><button onClick={logout} className="w-full rounded-xl border border-[#FF3366]/40 bg-[#FF3366]/10 text-[#FF7A98] font-bold py-3 flex items-center justify-center gap-2"><LogOut size={18}/> Sign out</button><HomeFooter /></section>
          : <SportsPage activeSection={section} teamSearch={teamSearch} onResetSection={() => setSection("home")} />}
        </main>
      )}

      {accountInfo && <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-label={accountInfo}><div className="w-full max-w-md rounded-2xl bg-white p-6 text-slate-900 shadow-2xl"><h2 className="text-xl font-black">{accountInfo}</h2><p className="mt-3 text-sm text-slate-600">{accountInfo === "How to play" ? "Choose a scheduled match, select available odds, review your stake and potential return, then place your bet. Keep your ticket code to verify the result." : accountInfo === "Customer service" ? "For account or payment assistance, use the customer support contact published by the operator. No support contact is configured in this frontend build." : `${accountInfo} information is not currently exposed by the connected backend. Your account and wallet data remain unchanged.`}</p><button type="button" onClick={() => setAccountInfo(null)} className="nx-btn-primary mt-5 w-full py-3">Close</button></div></div>}
      <AuthModal open={authOpen} mode={authMode} onClose={() => setAuthOpen(false)} onSwitchMode={setAuthMode} />
      <TicketVerificationModal open={verifyTicketOpen} initialWinner={winnerTicket} initialVerification={ticketVerification} onClose={() => { setVerifyTicketOpen(false); setWinnerTicket(null); setTicketVerification(null); }} />
      <Toaster
        position="top-center"
        theme="dark"
        toastOptions={{ style: { background: "#1E183E", border: "1px solid rgba(0,229,255,0.25)", color: "#F0EEF9" } }}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
