import React, { useEffect, useState } from "react";
import { Search, Wallet, Home, Radio, Ticket, UserRound, Moon, Sun, Gamepad2, ListChecks, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";

const money = (v) => `GHC${Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function Navbar({ tab, setTab, section = "home", setSection, onLogin, onSignup, onTeamSearch }) {
  const { user } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [openBetCount, setOpenBetCount] = useState(0);
  const [dark, setDark] = useState(() => { try { return localStorage.getItem("nexus-theme") === "dark"; } catch { return false; } });
  const isAuthed = user && typeof user === "object";
  const isStaff = isAuthed && ["super_admin", "admin", "sub_admin"].includes(user.role);

  useEffect(() => { onTeamSearch?.(search); }, [search, onTeamSearch]);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    try { localStorage.setItem("nexus-theme", dark ? "dark" : "light"); } catch { /* storage may be unavailable */ }
  }, [dark]);
  useEffect(() => {
    if (!isAuthed) return undefined;
    let active = true;
    const loadCount = async () => {
      try {
        const r = await api.get("/tickets");
        if (active) setOpenBetCount((Array.isArray(r.data) ? r.data : []).filter((t) => ["open", "active"].includes(String(t.status).toLowerCase())).length);
      } catch { if (active) setOpenBetCount(0); }
    };
    loadCount(); const timer = setInterval(loadCount, 15000);
    return () => { active = false; clearInterval(timer); };
  }, [isAuthed]);

  const topTabs = [
    { id: "home", label: "Home" }, { id: "live", label: "Live" },
    { id: "today", label: "Today" }, { id: "tomorrow", label: "Tomorrow" },
    { id: "boosted", label: "Boosted" }, { id: "games", label: "Games" },
  ];
  const bottom = [
    { id: "sports", label: "Home", Icon: Home }, { id: "live", label: "Live", Icon: Radio },
    { id: "slip", label: "Slip", Icon: Ticket }, { id: "my-bets", label: "My Bets", Icon: ListChecks },
    { id: "me", label: "Account", Icon: UserRound },
  ];
  const goWallet = () => setTab("cashier");
  const chooseTop = (id) => {
    if (id === "games") { setTab("games"); return; }
    setTab("sports"); setSection?.(id === "home" ? "home" : id === "live" ? "live" : id === "boosted" ? "boosted" : `${id}-matches`);
  };
  const activeTop = tab === "games" ? "games" : section === "home" ? "home" : section === "live" ? "live" : section.startsWith("today") ? "today" : section.startsWith("tomorrow") ? "tomorrow" : section.startsWith("boosted") ? "boosted" : "home";

  return <>
    <header className="nx-header sticky top-0 z-50">
      <div className="nx-header-inner">
        <button type="button" onClick={() => setTab("sports")} aria-label="Go to NexusPro home" className="nx-brand">
          <span className="nx-brand-mark">N</span><span className="nx-brand-name">Nexus<span>Pro</span></span>
        </button>
        <div className="flex-1" />
        {isAuthed && searchOpen && <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search teams or matches" aria-label="Search teams, leagues and matches" className="nx-search-input" />}
        {isAuthed && <button type="button" onClick={() => { setSearchOpen((v) => !v); if (searchOpen) { setSearch(""); onTeamSearch?.(""); } }} aria-label="Search" className="nx-icon-button"><Search size={21}/></button>}
        {isAuthed && <button type="button" onClick={() => setDark((v) => !v)} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} className="nx-icon-button">{dark ? <Moon size={21}/> : <Sun size={21}/>}</button>}
        {isAuthed ? <button type="button" onClick={goWallet} className="nx-balance-button" aria-label="Open wallet">{money(user.balance)}</button> : null}
        {isAuthed ? <button type="button" onClick={goWallet} className="nx-deposit-button">Deposit</button> : <div className="flex items-center gap-2"><button onClick={onLogin} className="nx-guest-button">Log in</button><button onClick={onSignup} className="nx-deposit-button">Sign up</button></div>}
        {isStaff && <button type="button" onClick={() => setTab("admin")} aria-label="Admin console" className="nx-icon-button nx-admin-shortcut"><ShieldCheck size={19}/></button>}
      </div>
    </header>
    {isAuthed && (tab === "sports" || tab === "live" || tab === "games") && <nav className="nx-sport-tabs" aria-label="Sports schedule">
      {topTabs.map((item) => <button key={item.id} type="button" onClick={() => chooseTop(item.id)} className={activeTop === item.id ? "active" : ""}>{item.label}</button>)}
    </nav>}
    {isAuthed && <nav aria-label="Main navigation" className="nx-bottom-nav">
      {bottom.map(({ id, label, Icon }) => <button key={id} type="button" onClick={() => { if (id === "sports") { setSection?.("home"); setTab("sports"); } else if (id === "live") { setSection?.("live"); setTab("live"); } else setTab(id); }} aria-current={tab === id ? "page" : undefined} className={tab === id ? "active" : ""}>
        <span className="nx-bottom-icon">{id === "sports" ? <span className="nx-bottom-n">N</span> : <Icon size={22} strokeWidth={tab === id ? 2.6 : 2}/>}{id === "my-bets" && openBetCount > 0 && <i>{openBetCount > 99 ? "99+" : openBetCount}</i>}</span>
        <span>{label}</span>
      </button>)}
    </nav>}
  </>;
}
