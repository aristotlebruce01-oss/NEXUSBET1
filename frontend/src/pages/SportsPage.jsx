import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Radio, RefreshCw, Clock3, Trophy, ChevronDown, ChevronUp, Copy, Ticket, X, WalletCards, Shield, MapPin, Search, Lock } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiErrorDetail } from "@/lib/api";
import { loadInternalSports } from "@/lib/internalSportsFeed";
import { useAuth } from "@/context/AuthContext";

const money = (v) => `₵${Number(v || 0).toFixed(2)}`;
const pickOdds = (e, s) => Number(e?.odds?.[s] ?? e?.[`odds_${s}`] ?? 0);
const scoreOf = (e) => ({ home:Number(e?.score?.home ?? e?.home_score ?? 0), away:Number(e?.score?.away ?? e?.away_score ?? 0) });
// Derive double-chance prices from this event's 1X2 odds. The more likely
// combined outcome (home+draw or away+draw) receives the lower price.
const doubleChanceOdds = (homeOdd, drawOdd, awayOdd) => {
  const values = [homeOdd, drawOdd, awayOdd].map(Number);
  if (values.some((v) => !Number.isFinite(v) || v <= 1)) return { homeDraw: 1.25, homeAway: 1.25, awayDraw: 1.25 };
  const implied = values.map((v) => 1 / v);
  const total = implied.reduce((sum, value) => sum + value, 0);
  const probs = implied.map((value) => value / total);
  const margin = 1.04;
  const price = (probability) => Math.max(1.01, Number((margin / probability).toFixed(2)));
  return {
    homeDraw: price(probs[0] + probs[1]),
    homeAway: price(probs[0] + probs[2]),
    awayDraw: price(probs[1] + probs[2]),
  };
};
const SCORE_OPTIONS = Array.from({ length: 7 }, (_, h) =>
  Array.from({ length: 7 }, (_, a) => `${h}-${a}`)
).flat();
const HT_FT_OPTIONS = ["1/1","1/X","1/2","X/1","X/X","X/2","2/1","2/X","2/2"];
const poisson = (n, lambda) => Math.exp(-lambda) * Math.pow(lambda, n) / ([1,1,2,6,24,120,720][n] || 720);
const fixtureMarketOdds = (event, selection, market = "") => {
  const homeOdd = Math.max(1.05, pickOdds(event,"home") || 1.9);
  const awayOdd = Math.max(1.05, pickOdds(event,"away") || 3.6);
  const drawOdd = Math.max(1.05, pickOdds(event,"draw") || 3.3);
  const idSeed = [...String(event?.id || `${event?.home}-${event?.away}`)].reduce((a,c)=>a+c.charCodeAt(0),0);
  const homeStrength = awayOdd / homeOdd;
  const total = 2.45 + ((idSeed % 13)-6)*0.025;
  const homeLambda = Math.max(0.65, Math.min(2.35, total * (0.5 + 0.5 * homeStrength/(1+homeStrength))));
  const awayLambda = Math.max(0.45, total-homeLambda);
  const margin = 1.08;
  const clampPrice = (prob, min = 1.06, max = 35) => Math.max(min, Math.min(max, Number((margin / Math.max(prob, 0.015)).toFixed(2))));

  const ftGrid = [];
  for (let h = 0; h <= 5; h++) {
    for (let a = 0; a <= 5; a++) {
      ftGrid.push({ h, a, p: poisson(h, homeLambda) * poisson(a, awayLambda) });
    }
  }
  const sumFt = (pred) => ftGrid.reduce((acc, g) => (pred(g.h, g.a) ? acc + g.p : acc), 0);

  if (/^[0-6]-[0-6]$/.test(selection)) {
    const rows = [];
    for (let h = 0; h <= 6; h++) for (let a = 0; a <= 6; a++) {
      const probability = poisson(h, homeLambda) * poisson(a, awayLambda);
      rows.push({ h, a, raw: margin / Math.max(probability, 1e-12) });
    }
    const capped = rows.filter(row => row.raw >= 250).sort((a, b) =>
      b.raw - a.raw || a.h - b.h || a.a - b.a
    );
    const index = capped.findIndex(row => `${row.h}-${row.a}` === selection);
    if (index >= 0) return Number((250 - index * 0.01).toFixed(2));
    const [h, a] = selection.split("-").map(Number);
    const probability = poisson(h, homeLambda) * poisson(a, awayLambda);
    return Math.max(2.8, Number((margin / Math.max(probability, 1e-12)).toFixed(2)));
  }
  if (market === "draw_no_bet") {
    const pH = sumFt((h, a) => h > a);
    const pA = sumFt((h, a) => a > h);
    const denom = Math.max(pH + pA, 0.05);
    return clampPrice((selection === "home" ? pH : pA) / denom, 1.05, 12);
  }
  if (market === "asian_handicap") {
    if (selection === "home_-0.5") return clampPrice(sumFt((h, a) => h > a), 1.08, 12);
    if (selection === "away_+0.5") return clampPrice(sumFt((h, a) => a >= h), 1.08, 12);
    if (selection === "home_+0.5") return clampPrice(sumFt((h, a) => h >= a), 1.08, 12);
    if (selection === "away_-0.5") return clampPrice(sumFt((h, a) => a > h), 1.08, 12);
    if (selection === "home_-1.5") return clampPrice(sumFt((h, a) => h - a >= 2), 1.18, 18);
    if (selection === "away_+1.5") return clampPrice(sumFt((h, a) => h - a <= 1), 1.05, 10);
    if (selection === "home_0" || selection === "away_0") {
      const pH = sumFt((h, a) => h > a);
      const pA = sumFt((h, a) => a > h);
      return clampPrice((selection === "home_0" ? pH : pA) / Math.max(pH + pA, 0.05), 1.05, 12);
    }
  }
  if (market === "european_handicap") {
    if (selection === "eh_0_1_home") return clampPrice(sumFt((h, a) => h - a >= 2), 1.2, 18);
    if (selection === "eh_0_1_draw") return clampPrice(sumFt((h, a) => h - a === 1), 1.8, 12);
    if (selection === "eh_0_1_away") return clampPrice(sumFt((h, a) => a >= h), 1.08, 12);
    if (selection === "eh_1_0_home") return clampPrice(sumFt((h, a) => h >= a), 1.08, 12);
    if (selection === "eh_1_0_draw") return clampPrice(sumFt((h, a) => a - h === 1), 1.8, 12);
    if (selection === "eh_1_0_away") return clampPrice(sumFt((h, a) => a - h >= 2), 1.2, 18);
  }
  if (market === "first_half_asian_handicap") {
    const hl = homeLambda * 0.48, al = awayLambda * 0.48;
    const sumFh = (pred) => {
      let s = 0;
      for (let h = 0; h <= 5; h++) for (let a = 0; a <= 5; a++) if (pred(h, a)) s += poisson(h, hl) * poisson(a, al);
      return s;
    };
    if (selection === "fh_home_-0.5") return clampPrice(sumFh((h, a) => h > a), 1.15, 12);
    if (selection === "fh_away_+0.5") return clampPrice(sumFh((h, a) => a >= h), 1.06, 10);
    if (selection === "fh_home_+0.5") return clampPrice(sumFh((h, a) => h >= a), 1.06, 10);
    if (selection === "fh_away_-0.5") return clampPrice(sumFh((h, a) => a > h), 1.15, 12);
    if (selection === "fh_home_0" || selection === "fh_away_0") {
      const pH = sumFh((h, a) => h > a), pA = sumFh((h, a) => a > h);
      return clampPrice((selection === "fh_home_0" ? pH : pA) / Math.max(pH + pA, 0.05), 1.08, 10);
    }
  }
  if (market === "first_half_over_under") {
    const hl = homeLambda * 0.48, al = awayLambda * 0.48;
    const [dir, raw] = selection.replace("fh_", "").split("_");
    const threshold = Math.floor(Number(raw));
    let over = 0;
    for (let h = 0; h <= 5; h++) for (let a = 0; a <= 5; a++) if (h + a > threshold) over += poisson(h, hl) * poisson(a, al);
    return clampPrice(dir === "over" ? over : 1 - over, 1.08, 12);
  }
  if (market === "ht_ft") {
    const [ht, ft] = selection.split("/");
    const hl = homeLambda * 0.48, al = awayLambda * 0.48;
    const slH = homeLambda - hl, slA = awayLambda - al;
    const matchRes = (h, a) => (h > a ? "1" : a > h ? "2" : "X");
    let prob = 0;
    for (let h1 = 0; h1 <= 4; h1++) for (let a1 = 0; a1 <= 4; a1++) {
      if (matchRes(h1, a1) !== ht) continue;
      const p1 = poisson(h1, hl) * poisson(a1, al);
      for (let h2 = 0; h2 <= 4; h2++) for (let a2 = 0; a2 <= 4; a2++) {
        if (matchRes(h1 + h2, a1 + a2) === ft) prob += p1 * poisson(h2, slH) * poisson(a2, slA);
      }
    }
    return clampPrice(prob, 1.9, 45);
  }
  if (market === "combo_1x2_ou") {
    const [res, dir, raw] = selection.split("_");
    const thr = Math.floor(Number(raw));
    const p = sumFt((h, a) => {
      const okRes = res === "1" ? h > a : res === "2" ? a > h : h === a;
      const okGoals = dir === "over" ? h + a > thr : h + a <= thr;
      return okRes && okGoals;
    });
    return clampPrice(p, 1.5, 28);
  }
  if (market === "combo_1x2_btts") {
    const [res, btts] = selection.split("_");
    const p = sumFt((h, a) => {
      const okRes = res === "1" ? h > a : res === "2" ? a > h : h === a;
      const okBtts = btts === "yes" ? h > 0 && a > 0 : h === 0 || a === 0;
      return okRes && okBtts;
    });
    return clampPrice(p, 1.45, 25);
  }
  if (market === "combo_dc_ou") {
    const [dc, dir, raw] = selection.split("_");
    const thr = Math.floor(Number(raw));
    const p = sumFt((h, a) => {
      const okDc = dc === "1X" ? h >= a : dc === "X2" ? a >= h : h !== a;
      const okGoals = dir === "over" ? h + a > thr : h + a <= thr;
      return okDc && okGoals;
    });
    return clampPrice(p, 1.25, 16);
  }
  if (market === "clean_sheet") {
    if (selection === "home_yes") return clampPrice(Math.exp(-awayLambda), 1.15, 12);
    if (selection === "home_no") return clampPrice(1 - Math.exp(-awayLambda), 1.08, 8);
    if (selection === "away_yes") return clampPrice(Math.exp(-homeLambda), 1.15, 14);
    if (selection === "away_no") return clampPrice(1 - Math.exp(-homeLambda), 1.06, 8);
  }
  if (market === "win_to_nil") {
    if (selection === "home_yes") return clampPrice(sumFt((h, a) => h > 0 && a === 0), 1.5, 18);
    if (selection === "away_yes") return clampPrice(sumFt((h, a) => a > 0 && h === 0), 1.6, 22);
  }
  if (market === "corners_over_under") {
    const [_, dir, raw] = selection.split("_");
    const cornerAvg = 9.4 + ((idSeed % 7) - 3) * 0.35;
    const diff = Number(raw) - cornerAvg;
    const overProb = 1 / (1 + Math.exp(diff * 0.55));
    return clampPrice(dir === "over" ? overProb : 1 - overProb, 1.15, 6.5);
  }
  if (market === "corners_1x2") {
    const pH = Math.min(0.68, Math.max(0.22, 0.42 + (homeLambda - awayLambda) * 0.14));
    const pD = 0.14;
    const pA = Math.max(0.15, 1 - pH - pD);
    return clampPrice(selection === "corners_home" ? pH : selection === "corners_draw" ? pD : pA, 1.25, 9.5);
  }
  if (market === "cards_over_under") {
    const [_, dir, raw] = selection.split("_");
    const cardAvg = 4.3 + ((idSeed % 5) - 2) * 0.25;
    const diff = Number(raw) - cardAvg;
    const overProb = 1 / (1 + Math.exp(diff * 0.75));
    return clampPrice(dir === "over" ? overProb : 1 - overProb, 1.15, 6.5);
  }

  if (selection.startsWith("over_") || selection.startsWith("under_")) {
    const line=Number(selection.split("_")[1]); const threshold=Math.floor(line);
    let over=0; for(let h=0;h<=5;h++) for(let a=0;a<=5;a++) if(h+a>threshold) over+=poisson(h,homeLambda)*poisson(a,awayLambda);
    const prob=selection.startsWith("over_")?over:1-over;
    return Math.max(1.12,Math.min(9,Number((margin/Math.max(prob,0.02)).toFixed(2))));
  }
  if(selection==="yes"||selection==="no"){
    const both=(1-Math.exp(-homeLambda))*(1-Math.exp(-awayLambda));
    const prob=selection==="yes"?both:1-both;
    return Math.max(1.18,Math.min(4.8,Number((margin/Math.max(prob,0.03)).toFixed(2))));
  }
  if(selection==="win1"||selection==="win2") return Number((selection==="win1"?Math.max(3.2,6.1+(idSeed%17)*0.11):Math.max(3.2,6.4+(idSeed%19)*0.10)).toFixed(2));
  if(["home","draw","away"].includes(selection)) {
    const hl=homeLambda*0.48, al=awayLambda*0.48; const probs={home:0,draw:0,away:0};
    for(let h=0;h<=5;h++) for(let a=0;a<=5;a++){const probability=poisson(h,hl)*poisson(a,al);probs[h>a?"home":a>h?"away":"draw"]+=probability;}
    return Number((margin/Math.max(probs[selection],0.02)).toFixed(2));
  }
  if(selection==="odd"||selection==="even") { let odd=0; for(let h=0;h<=5;h++) for(let a=0;a<=5;a++) if((h+a)%2) odd+=poisson(h,homeLambda)*poisson(a,awayLambda); return Number((margin/Math.max(selection==="odd"?odd:1-odd,0.02)).toFixed(2)); }
  if(/^(home|away)_(over|under)_\d+(?:\.\d+)?$/.test(selection)) { const [side,direction,raw]=selection.split("_"); const lambda=side==="home"?homeLambda:awayLambda; const thr=Math.floor(Number(raw)); const over=Array.from({length:6},(_,g)=>g>thr?poisson(g,lambda):0).reduce((a,b)=>a+b,0); return Number((margin/Math.max(direction==="over"?over:1-over,0.02)).toFixed(2)); }
  return 0;
};
const marketLabel = (m,s) => {
  if (m === "match_result") return ({home:"Home",draw:"Draw",away:"Away"}[s]||s);
  if (m === "double_chance") return s === "dc_team_1" ? "DC 1X" : s === "dc_12" ? "DC 12" : "DC X2";
  if (m === "draw_no_bet") return `DNB ${s === "home" ? "Home" : "Away"}`;
  if (m === "correct_score") return `Correct score ${s}`;
  if (m === "goals_over_under") return s.startsWith("over_") ? `Over ${s.slice(5)}` : `Under ${s.slice(6)}`;
  if (m === "both_teams_score") return s === "yes" ? "GG Yes" : "NG No";
  if (m === "asian_handicap") return `AH ${s.replace("_", " ")}`;
  if (m === "european_handicap") return `EH ${s.replace("eh_", "").replace(/_/g, " ")}`;
  if (m === "first_half_asian_handicap") return `1H AH ${s.replace("fh_", "").replace("_", " ")}`;
  if (m === "ht_ft") return `HT/FT ${s}`;
  if (m === "first_half_result") return `1st Half ${s}`;
  if (m === "first_half_over_under") return `1H ${s.replace("fh_", "").replace("_", " ")}`;
  if (m === "combo_1x2_ou") return `1X2 & O/U (${s.replace(/_/g, " ")})`;
  if (m === "combo_1x2_btts") return `1X2 & GG/NG (${s.replace(/_/g, " ")})`;
  if (m === "combo_dc_ou") return `DC & O/U (${s.replace(/_/g, " ")})`;
  if (m === "team_goals") return `${s.split("_")[0] === "home" ? "Home" : "Away"} ${s.split("_")[1]} ${s.split("_")[2]}`;
  if (m === "clean_sheet") return `Clean Sheet ${s.replace("_", " ")}`;
  if (m === "win_to_nil") return `${s === "home_yes" ? "Home" : "Away"} Win to Nil`;
  if (m === "corners_over_under") return `Corners ${s.replace("corners_", "").replace("_", " ")}`;
  if (m === "corners_1x2") return `Corners 1X2 (${s.replace("corners_", "")})`;
  if (m === "cards_over_under") return `Bookings ${s.replace("cards_", "").replace("_", " ")}`;
  if (m === "odd_even") return `Total Goals ${s}`;
  if (m === "win_either_half") return `${s === "home" ? "Home" : "Away"} to win either half`;
  return `HT Draw / ${s === "win1" ? "Win 1" : "Win 2"}`;
};

import TeamLogo from "@/components/TeamLogo";
import VirtualTeamLogo from "@/components/VirtualTeamLogo";
import LeagueCrest from "../components/LeagueCrest";
import HeroCarousel from "@/components/HeroCarousel";
import HomeFooter from "@/components/HomeFooter";
import TicketTools, { BookingCodeLoader } from "@/components/TicketTools";
import { CircleHelp, Wallet, TicketCheck, SearchCheck } from "lucide-react";

const HERO = "/nexusbet-player-banner.jpg";

export default function SportsPage({ activeSection="home", teamSearch="", onResetSection }) {
  const { user, setBalance, reload } = useAuth();
  const readMatchCache = () => { try { const cached = JSON.parse(sessionStorage.getItem("nexus_internal_match_cache_v1") || "null"); return cached && Date.now() - cached.savedAt < 10 * 60 * 1000 ? cached : null; } catch { return null; } };
  const initialMatchCache = readMatchCache();
  const [events,setEvents]=useState(initialMatchCache?.events || []), [virtual,setVirtual]=useState(initialMatchCache?.virtual || []), [loading,setLoading]=useState(!initialMatchCache), [filter,setFilter]=useState("all"), [now,setNow]=useState(Date.now());
  const [leagues,setLeagues]=useState([]), [leagueOpen,setLeagueOpen]=useState(null), [helpOpen,setHelpOpen]=useState(false), [selectedMatch,setSelectedMatch]=useState(null), [marketTab,setMarketTab]=useState("all");
  const [expanded,setExpanded]=useState({}), [selections,setSelections]=useState([]), [stake,setStake]=useState(""), [bookingCode,setBookingCode]=useState(""), [loadedTicket,setLoadedTicket]=useState(null), [busy,setBusy]=useState(false), [placedBetSummary,setPlacedBetSummary]=useState(null), [myBetOpen,setMyBetOpen]=useState(false), [myBetPosition,setMyBetPosition]=useState(null);
  const myBetDragRef = useRef(null);
  const suppressMyBetClickRef = useRef(false);
  const ticketStatusesRef = useRef(null);
  const load=useCallback(async()=>{try{
    // Keep the home fixture feed independent of ticket-history latency.
    const [a,b]=await Promise.allSettled([
      loadInternalSports(),
      api.get("/virtual-football/matches?limit=120")
    ]);
    if(a.status==="rejected") throw a.reason;
    const nextEvents=a.value, nextVirtual=b.status==="fulfilled" && Array.isArray(b.value.data)?b.value.data:[];
    setEvents(nextEvents);setVirtual(nextVirtual);
    try { sessionStorage.setItem("nexus_internal_match_cache_v1", JSON.stringify({events:nextEvents,virtual:nextVirtual,savedAt:Date.now()})); } catch {}
    if(activeSection==="leagues"){ api.get("/leagues").then(({data})=>setLeagues(Array.isArray(data)?data:[])).catch(()=>{}); }
    if(user) {
      api.get("/tickets").then(({data}) => {
        if (!Array.isArray(data)) return;
        const nextStatuses=Object.fromEntries(data.map((ticket)=>[ticket.id || ticket.booking_code, ticket.status]));
        const winnerKey=`nexus_seen_winners_${user.id}`;
        let seen=[];
        try { seen=JSON.parse(localStorage.getItem(winnerKey)||"[]"); } catch {}
        const newlyWon = data.find((ticket)=>String(ticket.status).toLowerCase()==="won" && !seen.includes(ticket.id || ticket.booking_code) && (ticket.settled_at || ticket.created_at));
        if(newlyWon){
          const id=newlyWon.id || newlyWon.booking_code;
          localStorage.setItem(winnerKey, JSON.stringify([...seen, id].slice(-50)));
          window.dispatchEvent(new CustomEvent("nexus:ticket-won", { detail: { ...newlyWon, ticket_id: newlyWon.id, verify_code: newlyWon.verify_code || newlyWon.booking_code, verification_timestamp: newlyWon.settled_at || new Date().toISOString() } }));
        }
        ticketStatusesRef.current=nextStatuses;
      }).catch(()=>{});
    }
  }catch(e){toast.error(formatApiErrorDetail(e?.response?.data?.detail)||"Unable to load matches")}finally{setLoading(false)}}, [user, activeSection]);
  useEffect(()=>{load();const r=setInterval(load,15000),t=setInterval(()=>setNow(Date.now()),1000);return()=>{clearInterval(r);clearInterval(t)}},[load]);
  useEffect(()=>{const fn=(e)=>{const ticket=e.detail;setLoadedTicket(ticket);setBookingCode(ticket?.booking_code||"");setSelections(ticket?.selections||[]);setStake(Number(ticket?.stake||0)>0?String(ticket.stake):"");setMyBetOpen(true);};window.addEventListener("nexus:load-ticket",fn);return()=>window.removeEventListener("nexus:load-ticket",fn)},[]);
  useEffect(()=>{setSelectedMatch(old=>old?.simulated ? (events.find(e=>e.id===old.id)||old) : old);},[events]);
  const all=[...events,...virtual.map(x=>({...x,sport:"Virtual Football"}))];
  const sports=useMemo(()=>["all",...Array.from(new Set(["Football","Basketball","Tennis",...events.map(e=>e.sport).filter(Boolean)]))],[events]);
  const normalized=activeSection==="live-score-update"?"live":activeSection;
  const isLive=e=>["live","halftime"].includes(String(e.status||"").toLowerCase())||["live","halftime"].includes(String(e.phase||"").toLowerCase())||e.is_live===true;
  const todayKey=new Date().toISOString().slice(0,10); const isToday=e=>String(e.start_time||e.kickoff_at||e.kickoff||e.created_at||"").slice(0,10)===todayKey;
  const tomorrowKey=new Date(Date.now()+86400000).toISOString().slice(0,10); const isTomorrow=e=>String(e.start_time||e.kickoff_at||e.kickoff||"").slice(0,10)===tomorrowKey;
  const sectionEvents=normalized==="live"?events.filter(isLive):normalized==="today-matches"?events.filter(e=>isToday(e)&&String(e.status||"").toLowerCase()!=="finished"):normalized==="tomorrow-matches"?events.filter(e=>isTomorrow(e)&&String(e.status||"").toLowerCase()!=="finished"):normalized.startsWith("boosted")?events.filter(e=>e.boosted||e.is_boosted):events.filter(e=>String(e.status||"").toLowerCase()!=="finished");
  const searchTerm=String(teamSearch||"").trim().toLowerCase();
  const matchesTeamSearch=(event)=>!searchTerm||`${event.home||""} ${event.away||""} ${event.league||""} ${event.name||""} ${event.sport||""}`.toLowerCase().includes(searchTerm);
  const visible=(filter==="all"?sectionEvents:sectionEvents.filter(e=>e.sport===filter)).filter(matchesTeamSearch);
  const visibleVirtual=(normalized==="live"?virtual.filter(isLive):virtual.filter(e=>String(e.status||"").toLowerCase()!=="finished")).filter(matchesTeamSearch);
  const startingNext=events.filter(e=>String(e.status||"").toLowerCase()==="open"&&e.kickoff_at&&new Date(e.kickoff_at).getTime()>=Date.now()).sort((a,b)=>new Date(a.kickoff_at)-new Date(b.kickoff_at)).slice(0,8);
  const toggleSelection=(event,market,selection)=>{
    if (String(event.phase||event.status||"").toLowerCase().includes("live") || event.is_live===true) return toast.error("Odds are locked while the match is live");
    const odds=market==="match_result"?pickOdds(event,selection):market==="double_chance"?doubleChanceOdds(pickOdds(event,"home"),pickOdds(event,"draw"),pickOdds(event,"away"))[selection==="dc_team_1"?"homeDraw":selection==="dc_12"?"homeAway":"awayDraw"]:fixtureMarketOdds(event,selection,market);
    if(!odds)return toast.error("Odds unavailable for this selection");
    setLoadedTicket(null); setSelections(cur=>{const other=cur.filter(x=>x.event_id!==event.id);const existing=cur.find(x=>x.event_id===event.id);const next=existing?.market===market&&existing?.selection===selection?other:[...other,{event_id:event.id,market,selection,odds,home:event.home,away:event.away,league:event.league,kickoff_at:event.kickoff_at||event.start_time||event.kickoff||null}];try{localStorage.setItem("nexus_slip_selections",JSON.stringify(next));}catch{} window.dispatchEvent(new CustomEvent("nexus:slip-selections",{detail:next}));return next;});
  };
  const calculatedSelectionOdds=selections.reduce((a,x)=>a*Number(x.odds||1),1); const totalOdds=(loadedTicket?.booking_code===bookingCode.trim().toUpperCase() && Number(loadedTicket?.total_odds)>0) ? Number(loadedTicket.total_odds) : calculatedSelectionOdds; const amount=Number(stake||0); const potential=amount*totalOdds;
  const createBooking=async()=>{if(!selections.length)return toast.error("Select at least one match");setBusy(true);try{const r=await api.post("/tickets",{selections:selections.map(({event_id,market,selection})=>({event_id,market,selection})),stake:0});setBookingCode(r.data.ticket.booking_code);setLoadedTicket(r.data.ticket);toast.success(`Booking code ${r.data.ticket.booking_code} generated`)}catch(e){toast.error(formatApiErrorDetail(e?.response?.data?.detail)||"Could not generate booking code")}finally{setBusy(false)}};
  const placeTicket=async()=>{if(!selections.length&&!loadedTicket)return toast.error("Select matches or load a booking code");if(!Number.isFinite(amount) || amount <= 0){toast.error("Enter a valid stake amount greater than zero.");return;}setBusy(true);try{let code=bookingCode;if(!code){const r=await api.post("/tickets",{selections:selections.map(({event_id,market,selection})=>({event_id,market,selection})),stake:0});code=r.data.ticket.booking_code;setBookingCode(code)}const r=await api.post(`/tickets/${encodeURIComponent(code)}/place`,{stake:amount});const placed=r.data.ticket;setBalance(r.data.balance);setLoadedTicket(placed);setSelections([]);setStake("");setPlacedBetSummary({booking_code:placed.booking_code,verify_code:placed.verify_code || placed.booking_code,stake:Number(placed.stake||amount),potential_win:Number(placed.potential_win||0),bet_type:placed.bet_type||((placed.selections||[]).length>1?"Multiple":"Singles")});await reload()}catch(e){const detail=formatApiErrorDetail(e?.response?.data?.detail)||"Bet placement failed";toast.error(detail);if(String(detail).toLowerCase().includes("deposit"))toast.info("Go to Wallet /Deposit to fund your wallet")}finally{setBusy(false)}};
  const loadCode=async()=>{if(!bookingCode.trim())return;try{const r=await api.get(`/tickets/verify/${encodeURIComponent(bookingCode.trim())}`);const ticket=r.data.ticket;setLoadedTicket(ticket);setSelections((ticket.selections||[]).map(s=>({...s,odds:Number(s.odds||0)})));setStake(ticket.stake>0?String(ticket.stake):"");toast.success(`Booking code loaded into My Bet · ${Number(ticket.total_odds||1).toFixed(2)} odds`) }catch(e){toast.error(formatApiErrorDetail(e?.response?.data?.detail)||"Booking code not found")}};
  const Market=({event,market,selection,label,odds})=>{const locked=isLive(event);return <button type="button" disabled={locked} aria-disabled={locked} title={locked?"Odds locked for live matches":"Select odds"} onClick={()=>toggleSelection(event,market,selection)} className={`rounded-lg p-2 text-center text-xs border ${locked?"cursor-not-allowed bg-[#E9EFF5] border-[#DCE4EB] text-[#8B98A6]":"border-white/10"} ${!locked&&selections.find(x=>x.event_id===event.id && x.market===market)?.selection===selection?"bg-[#00E5FF] text-black border-[#00E5FF]":!locked?"bg-[#221c46]":""}`}><div className="opacity-80">{label}</div><b className="mt-1 flex items-center justify-center gap-1">{locked?<Lock size={15} strokeWidth={2.2} aria-label="Locked"/>:Number(odds).toFixed(2)}</b></button>};
  const SimulatedCard=({event})=>{
    const sc=scoreOf(event), live=isLive(event);
    return <div className="nx-card p-4">
      <div className="flex justify-between gap-2 text-xs"><span>{event.league} · {event.sport}</span><span>Simulated</span></div>
      <button type="button" className="mt-3 grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2" onClick={()=>{setSelectedMatch(event);setExpanded(c=>({...c,[event.id]:true}));}}>
        <span className="flex items-center gap-2"><TeamLogo name={event.home} logoUrl={event.home_logo_url}/>{event.home}</span>
        <b>{live?`${sc.home}:${sc.away}`:"VS"}</b>
        <span className="flex items-center justify-end gap-2">{event.away}<TeamLogo name={event.away} logoUrl={event.away_logo_url}/></span>
      </button>
      <p className="mt-2 text-xs">{event.status==="halftime"?"Half Time":live?`${event.minute}′ live`:new Date(event.kickoff_at).toLocaleString()}</p>
      <div className="mt-3 flex flex-wrap gap-3 text-sm">{Object.entries(event.odds||{}).filter(([,v])=>v!=null).map(([k,v])=><span key={k}>{k}: {Number(v).toFixed(2)}</span>)}</div>
      <p className="mt-2 text-xs opacity-70">Simulation · odds for display only</p>
      {expanded[event.id]&&<div className="mt-3 text-xs"><pre className="whitespace-pre-wrap">{JSON.stringify(event.stats||{},null,2)}</pre>{(event.events||[]).map((e,i)=><div key={i}>{e.minute}′ {e.type}</div>)}</div>}
    </div>;
  };
  const Card=({event,isVirtual=false})=>{if(event.simulated) return <SimulatedCard event={event}/>; const sc=scoreOf(event);const odds=event.odds||{};const validOdd=(value,fallback)=>{const n=Number(value);return Number.isFinite(n)&&n>1?n:fallback;};const home=validOdd(odds.home ?? pickOdds(event,"home"),1.85),draw=validOdd(odds.draw ?? pickOdds(event,"draw"),3.4),away=validOdd(odds.away ?? pickOdds(event,"away"),3.75);const dcOdds=doubleChanceOdds(home,draw,away);const liveNow=isLive(event);const Logo=isVirtual?VirtualTeamLogo:TeamLogo;return <div className="nx-card p-4">
    <div className="flex items-center justify-between"><span className="text-[10px] font-black uppercase tracking-wider text-[#00E5FF]">{event.sport||"Football"}</span><span className="text-[10px] text-[#A29DBE]"><Radio size={11} className="inline mr-1"/>{event.status==="halftime"?"HT":(event.phase||event.status||"scheduled")}{event.status==="live"?` · ${event.minute??0}'`:""}</span></div>
    <button type="button" className="w-full text-left mt-3" onClick={()=>{setSelectedMatch(event);setExpanded(c=>({...c,[event.id]:true}));}}><div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2"><div className="flex items-center gap-2"><Logo name={event.home} logoUrl={isVirtual?undefined:event.home_logo_url} size={38}/><span className="font-semibold text-sm">{event.home}</span></div><span className="text-[#FFD700] font-black">{["live","halftime"].includes(String(event.status||"").toLowerCase()) ? `${sc.home}:${sc.away}` : "VS"}</span><div className="flex items-center justify-end gap-2"><span className="font-semibold text-sm text-right">{event.away}</span><Logo name={event.away} logoUrl={isVirtual?undefined:event.away_logo_url} size={38}/></div></div><p className="text-xs text-[#6E688D] mt-2">{event.league||"League"} · {event.status==="halftime" ? "Half Time" : event.status==="live" ? `${event.minute??0}' live` : event.kickoff_at ? new Date(event.kickoff_at).toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"}) : "Scheduled"}</p></button>
    {liveNow&&<div className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-center text-xs font-black tracking-wide text-amber-300"><Shield size={14} className="inline mr-1"/> {event.status==="halftime"?"HALF TIME · ODDS LOCKED":"LIVE SCORE UPDATE · ODDS LOCKED"}</div>}<div className={`grid ${["basketball","tennis"].includes(String(event.sport||"").toLowerCase())?"grid-cols-2":"grid-cols-3"} gap-2 mt-3`}><Market event={event} market="match_result" selection="home" label={["basketball","tennis"].includes(String(event.sport||"").toLowerCase())?"Home Win":"Home"} odds={home}/>{!["basketball","tennis"].includes(String(event.sport||"").toLowerCase())&&<Market event={event} market="match_result" selection="draw" label="Draw" odds={draw}/>}<Market event={event} market="match_result" selection="away" label={["basketball","tennis"].includes(String(event.sport||"").toLowerCase())?"Away Win":"Away"} odds={away}/></div>
    {expanded[event.id]&&!["basketball","tennis"].includes(String(event.sport||"").toLowerCase())&&(
      <div className="mt-4 border-t border-white/10 pt-4 space-y-4">
        <div className="flex flex-nowrap gap-1.5 overflow-x-auto whitespace-nowrap pb-2">
          {[
            ["all","All Markets"],
            ["main","Main"],
            ["goals","Goals & Score"],
            ["handicap","Handicaps"],
            ["halftime","Half-Time"],
            ["combo","Combos"],
            ["correct_score","Correct Score"],
            ["corners_cards","Corners & Cards"],
          ].map(([k,lbl])=>(
            <button key={k} type="button" onClick={()=>setMarketTab(k)} className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold border ${marketTab===k?"bg-[#00E5FF] text-black border-[#00E5FF]":"border-white/10 bg-[#221c46]/60 text-[#A29DBE] hover:text-white"}`}>{lbl}</button>
          ))}
        </div>

        {(marketTab==="all"||marketTab==="main")&&<>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">Double Chance (1X, 12, X2)</div>
            <div className="grid grid-cols-3 gap-2">
              <Market event={event} market="double_chance" selection="dc_team_1" label="1X" odds={dcOdds.homeDraw}/>
              <Market event={event} market="double_chance" selection="dc_12" label="12" odds={dcOdds.homeAway}/>
              <Market event={event} market="double_chance" selection="dc_team_2" label="X2" odds={dcOdds.awayDraw}/>
            </div>
          </div>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">Draw No Bet (DNB)</div>
            <div className="grid grid-cols-2 gap-2">
              <Market event={event} market="draw_no_bet" selection="home" label={`${event.home} (DNB)`} odds={fixtureMarketOdds(event,"home","draw_no_bet")}/>
              <Market event={event} market="draw_no_bet" selection="away" label={`${event.away} (DNB)`} odds={fixtureMarketOdds(event,"away","draw_no_bet")}/>
            </div>
          </div>
        </>}

        {(marketTab==="all"||marketTab==="goals")&&<>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">Over / Under Goals</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{["0.5","1.5","2.5","3.5","4.5","5.5"].flatMap(line=>[<Market key={`o${line}`} event={event} market="goals_over_under" selection={`over_${line}`} label={`Over ${line}`} odds={fixtureMarketOdds(event,`over_${line}`)}/>,<Market key={`u${line}`} event={event} market="goals_over_under" selection={`under_${line}`} label={`Under ${line}`} odds={fixtureMarketOdds(event,`under_${line}`)}/>])}</div>
          </div>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">GG / NG (Both Teams to Score)</div>
            <div className="grid grid-cols-2 gap-2"><Market event={event} market="both_teams_score" selection="yes" label="GG Yes" odds={fixtureMarketOdds(event,"yes")}/><Market event={event} market="both_teams_score" selection="no" label="NG No" odds={fixtureMarketOdds(event,"no")}/></div>
          </div>
          <div>
            {marketTab !== "correct_score" && <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">Correct Score</div>}
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">{SCORE_OPTIONS.map(s=><Market key={s} event={event} market="correct_score" selection={s} label={s} odds={fixtureMarketOdds(event,s)}/>)}</div>
          </div>
        </>}

        {marketTab==="correct_score"&&<div>
          <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">Correct Score</div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">{SCORE_OPTIONS.map(s=><Market key={s} event={event} market="correct_score" selection={s} label={s} odds={fixtureMarketOdds(event,s)}/>)}</div>
        </div>}
        {(marketTab==="all"||marketTab==="handicap")&&<>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">Asian Handicap</div>
            <div className="grid grid-cols-2 gap-2">
              {[["home_-0.5",`${event.home} -0.5`],["away_+0.5",`${event.away} +0.5`],["home_0",`${event.home} 0.0`],["away_0",`${event.away} 0.0`],["home_+0.5",`${event.home} +0.5`],["away_-0.5",`${event.away} -0.5`],["home_-1.5",`${event.home} -1.5`],["away_+1.5",`${event.away} +1.5`]].map(([sel,lbl])=>(
                <Market key={sel} event={event} market="asian_handicap" selection={sel} label={lbl} odds={fixtureMarketOdds(event,sel,"asian_handicap")}/>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">Handicap (3-Way European)</div>
            <div className="grid grid-cols-3 gap-2">
              {[["eh_0_1_home","0:1 Home"],["eh_0_1_draw","0:1 Draw"],["eh_0_1_away","0:1 Away"],["eh_1_0_home","1:0 Home"],["eh_1_0_draw","1:0 Draw"],["eh_1_0_away","1:0 Away"]].map(([sel,lbl])=>(
                <Market key={sel} event={event} market="european_handicap" selection={sel} label={lbl} odds={fixtureMarketOdds(event,sel,"european_handicap")}/>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">1st Half Asian Handicap</div>
            <div className="grid grid-cols-2 gap-2">
              {[["fh_home_-0.5",`1H ${event.home} -0.5`],["fh_away_+0.5",`1H ${event.away} +0.5`],["fh_home_0",`1H ${event.home} 0.0`],["fh_away_0",`1H ${event.away} 0.0`],["fh_home_+0.5",`1H ${event.home} +0.5`],["fh_away_-0.5",`1H ${event.away} -0.5`]].map(([sel,lbl])=>(
                <Market key={sel} event={event} market="first_half_asian_handicap" selection={sel} label={lbl} odds={fixtureMarketOdds(event,sel,"first_half_asian_handicap")}/>
              ))}
            </div>
          </div>
        </>}

        {(marketTab==="all"||marketTab==="halftime")&&<>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">Half-Time / Full-Time (HT/FT)</div>
            <div className="grid grid-cols-3 gap-2">
              {HT_FT_OPTIONS.map(sel=><Market key={sel} event={event} market="ht_ft" selection={sel} label={sel} odds={fixtureMarketOdds(event,sel,"ht_ft")}/>)}
            </div>
          </div>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">1st Half 1X2</div>
            <div className="grid grid-cols-3 gap-2">{["home","draw","away"].map(side=><Market key={`fh-${side}`} event={event} market="first_half_result" selection={side} label={side === "home" ? "1st Half 1" : side === "draw" ? "1st Half X" : "1st Half 2"} odds={fixtureMarketOdds(event,side)}/>)}</div>
          </div>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">1st Half Over / Under</div>
            <div className="grid grid-cols-2 gap-2">
              {["0.5","1.5","2.5"].flatMap(line=>[
                <Market key={`fho${line}`} event={event} market="first_half_over_under" selection={`fh_over_${line}`} label={`1H Over ${line}`} odds={fixtureMarketOdds(event,`fh_over_${line}`,"first_half_over_under")}/>,
                <Market key={`fhu${line}`} event={event} market="first_half_over_under" selection={`fh_under_${line}`} label={`1H Under ${line}`} odds={fixtureMarketOdds(event,`fh_under_${line}`,"first_half_over_under")}/>
              ])}
            </div>
          </div>
        </>}

        {(marketTab==="all"||marketTab==="combo")&&<>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">1X2 &amp; Over/Under (2.5)</div>
            <div className="grid grid-cols-2 gap-2">
              {[["1_over_2.5","1 & Over 2.5"],["1_under_2.5","1 & Under 2.5"],["X_over_2.5","X & Over 2.5"],["X_under_2.5","X & Under 2.5"],["2_over_2.5","2 & Over 2.5"],["2_under_2.5","2 & Under 2.5"]].map(([sel,lbl])=>(
                <Market key={sel} event={event} market="combo_1x2_ou" selection={sel} label={lbl} odds={fixtureMarketOdds(event,sel,"combo_1x2_ou")}/>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">1X2 &amp; GG/NG</div>
            <div className="grid grid-cols-2 gap-2">
              {[["1_yes","1 & GG Yes"],["1_no","1 & NG No"],["X_yes","X & GG Yes"],["X_no","X & NG No"],["2_yes","2 & GG Yes"],["2_no","2 & NG No"]].map(([sel,lbl])=>(
                <Market key={sel} event={event} market="combo_1x2_btts" selection={sel} label={lbl} odds={fixtureMarketOdds(event,sel,"combo_1x2_btts")}/>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">Double Chance &amp; Over/Under (2.5)</div>
            <div className="grid grid-cols-2 gap-2">
              {[["1X_over_2.5","1X & Over 2.5"],["1X_under_2.5","1X & Under 2.5"],["12_over_2.5","12 & Over 2.5"],["12_under_2.5","12 & Under 2.5"],["X2_over_2.5","X2 & Over 2.5"],["X2_under_2.5","X2 & Under 2.5"]].map(([sel,lbl])=>(
                <Market key={sel} event={event} market="combo_dc_ou" selection={sel} label={lbl} odds={fixtureMarketOdds(event,sel,"combo_dc_ou")}/>
              ))}
            </div>
          </div>
        </>}

        {(marketTab==="all"||marketTab==="specials")&&<>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">Home / Away Team Over/Under</div>
            <div className="grid grid-cols-2 gap-2">{["home_over_0.5","home_under_0.5","home_over_1.5","home_under_1.5","away_over_0.5","away_under_0.5","away_over_1.5","away_under_1.5"].map(sel=><Market key={sel} event={event} market="team_goals" selection={sel} label={`${sel.startsWith("home") ? event.home : event.away} ${sel.split("_")[1]} ${sel.split("_")[2]}`} odds={fixtureMarketOdds(event,sel)}/>)}</div>
          </div>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">Clean Sheet (Home / Away)</div>
            <div className="grid grid-cols-2 gap-2">
              <Market event={event} market="clean_sheet" selection="home_yes" label={`${event.home} Clean Sheet Yes`} odds={fixtureMarketOdds(event,"home_yes","clean_sheet")}/>
              <Market event={event} market="clean_sheet" selection="home_no" label={`${event.home} Clean Sheet No`} odds={fixtureMarketOdds(event,"home_no","clean_sheet")}/>
              <Market event={event} market="clean_sheet" selection="away_yes" label={`${event.away} Clean Sheet Yes`} odds={fixtureMarketOdds(event,"away_yes","clean_sheet")}/>
              <Market event={event} market="clean_sheet" selection="away_no" label={`${event.away} Clean Sheet No`} odds={fixtureMarketOdds(event,"away_no","clean_sheet")}/>
            </div>
          </div>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">Win to Nil (Home / Away)</div>
            <div className="grid grid-cols-2 gap-2">
              <Market event={event} market="win_to_nil" selection="home_yes" label={`${event.home} Win to Nil`} odds={fixtureMarketOdds(event,"home_yes","win_to_nil")}/>
              <Market event={event} market="win_to_nil" selection="away_yes" label={`${event.away} Win to Nil`} odds={fixtureMarketOdds(event,"away_yes","win_to_nil")}/>
            </div>
          </div>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">Total Goals Odd / Even &amp; Win Either Half</div>
            <div className="grid grid-cols-2 gap-2">
              {["odd","even"].map(sel=><Market key={sel} event={event} market="odd_even" selection={sel} label={sel.toUpperCase()} odds={fixtureMarketOdds(event,sel)}/>)}
              {["home","away"].map(sel=><Market key={`weh-${sel}`} event={event} market="win_either_half" selection={sel} label={`${sel === "home" ? event.home : event.away} Win Either Half`} odds={fixtureMarketOdds(event,sel)}/>)}
            </div>
          </div>
        </>}

        {(marketTab==="all"||marketTab==="corners_cards")&&<>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">Total Corners Over / Under</div>
            <div className="grid grid-cols-2 gap-2">
              {["8.5","9.5","10.5"].flatMap(line=>[
                <Market key={`co${line}`} event={event} market="corners_over_under" selection={`corners_over_${line}`} label={`Corners Over ${line}`} odds={fixtureMarketOdds(event,`corners_over_${line}`,"corners_over_under")}/>,
                <Market key={`cu${line}`} event={event} market="corners_over_under" selection={`corners_under_${line}`} label={`Corners Under ${line}`} odds={fixtureMarketOdds(event,`corners_under_${line}`,"corners_over_under")}/>
              ])}
            </div>
          </div>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">1X2 Corners</div>
            <div className="grid grid-cols-3 gap-2">
              <Market event={event} market="corners_1x2" selection="corners_home" label="Corners 1" odds={fixtureMarketOdds(event,"corners_home","corners_1x2")}/>
              <Market event={event} market="corners_1x2" selection="corners_draw" label="Corners X" odds={fixtureMarketOdds(event,"corners_draw","corners_1x2")}/>
              <Market event={event} market="corners_1x2" selection="corners_away" label="Corners 2" odds={fixtureMarketOdds(event,"corners_away","corners_1x2")}/>
            </div>
          </div>
          <div>
            <div className="text-xs font-black uppercase text-[#00E5FF] mb-2">Total Bookings (Cards) Over / Under</div>
            <div className="grid grid-cols-2 gap-2">
              {["3.5","4.5","5.5"].flatMap(line=>[
                <Market key={`bo${line}`} event={event} market="cards_over_under" selection={`cards_over_${line}`} label={`Cards Over ${line}`} odds={fixtureMarketOdds(event,`cards_over_${line}`,"cards_over_under")}/>,
                <Market key={`bu${line}`} event={event} market="cards_over_under" selection={`cards_under_${line}`} label={`Cards Under ${line}`} odds={fixtureMarketOdds(event,`cards_under_${line}`,"cards_over_under")}/>
              ])}
            </div>
          </div>
        </>}
      </div>
    )}
    <div className="mt-3 flex justify-between text-[11px] text-[#A29DBE]"><span><Clock3 size={12} className="inline mr-1"/>{event.status||"scheduled"}</span>{!["basketball","tennis"].includes(String(event.sport||"").toLowerCase())&&<button onClick={()=>setExpanded(c=>({...c,[event.id]:!c[event.id]}))} className="text-[#00E5FF]">{expanded[event.id]?<><ChevronUp size={13} className="inline"/> Hide markets</>:<><ChevronDown size={13} className="inline"/> More markets</>}</button>}</div>
  </div>};
  if (selectedMatch) return <section className="space-y-4">
    <button type="button" onClick={()=>setSelectedMatch(null)} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 shadow-sm"><span aria-hidden="true">←</span> Back to matches</button>
    <div className="rounded-2xl border border-slate-200 bg-white p-4 text-slate-900"><div className="text-xs font-black uppercase tracking-wider text-cyan-800">{selectedMatch.league || selectedMatch.sport || "Match details"}</div><h1 className="mt-1 text-xl font-black">{selectedMatch.home} vs {selectedMatch.away}</h1><p className="mt-1 text-xs text-slate-500">{selectedMatch.kickoff_at ? new Date(selectedMatch.kickoff_at).toLocaleString() : "Scheduled match"}</p></div>
    <Card event={selectedMatch} isVirtual={selectedMatch.sport === "Virtual Football"}/>
  </section>;
  if(activeSection==="leagues") return <section className="space-y-6">
    <div className="nx-card p-6 sm:p-8"><div className="flex items-start justify-between gap-4"><div><span className="text-xs font-black uppercase tracking-[.22em] text-[#00E5FF]">Football Leagues</span><h1 className="text-3xl sm:text-4xl font-black mt-2">2026/27 League Clubs</h1><p className="text-sm text-[#A29DBE] mt-2">Tap a league to view its current clubs, official display names and real club crests.</p></div><Shield className="text-[#FFD700]" size={32}/></div></div>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">{leagues.map(l=><div key={l.slug} className="nx-card overflow-hidden"><button type="button" onClick={()=>setLeagueOpen(leagueOpen===l.slug?null:l.slug)} className="w-full p-5 text-left hover:bg-white/[.03]"><div className="flex items-center justify-between gap-3"><div><div className="text-xs uppercase tracking-wider font-black text-[#00E5FF]">{l.country} · {l.season}</div><h2 className="text-xl sm:text-2xl font-black mt-1">{l.name}</h2><p className="text-xs text-[#A29DBE] mt-1">{l.team_count} clubs</p></div><ChevronDown className={`transition-transform ${leagueOpen===l.slug?"rotate-180":""}`} /></div></button>{leagueOpen===l.slug&&<div className="px-5 pb-5 border-t border-white/10"><div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-4">{l.teams.map(team=><div key={team.name} className="rounded-xl bg-black/20 border border-white/10 p-3 flex items-center gap-3 min-w-0"><LeagueCrest name={team.name} logoUrl={team.logo_url} size={38}/><div className="min-w-0"><div className="font-bold text-xs sm:text-sm leading-tight">{team.name}</div><div className="text-[9px] text-[#6E688D] mt-1">Official crest</div></div></div>)}</div></div>}</div>)}</div>
  </section>;
  return <div className="space-y-5">
    {activeSection === "home" && <>
      <HeroCarousel />
      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        <button type="button" onClick={() => document.getElementById("nx-booking-load")?.scrollIntoView({behavior:"smooth",block:"center"})} className="nx-quick-action"><TicketCheck/><span>Load code</span></button>
        <button type="button" onClick={() => document.getElementById("nx-ticket-verify")?.scrollIntoView({behavior:"smooth",block:"center"})} className="nx-quick-action"><SearchCheck/><span>Check bet</span></button>
        <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("nexus:go-wallet"))} className="nx-quick-action"><Wallet/><span>Deposit</span></button>
        <button type="button" onClick={() => setHelpOpen(true)} className="nx-quick-action"><CircleHelp/><span>How to play</span></button>
      </div>
      <div id="nx-ticket-verify" className="grid grid-cols-1 lg:grid-cols-2 gap-3"><TicketTools/><div id="nx-booking-load"><BookingCodeLoader/></div></div>
      {helpOpen && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-label="How to play"><div className="w-full max-w-lg rounded-2xl bg-white p-6 text-slate-900 shadow-2xl"><div className="flex items-center justify-between"><h2 className="text-xl font-black">How to play</h2><button type="button" onClick={()=>setHelpOpen(false)} className="rounded-lg px-3 py-2 text-slate-500">Close</button></div><ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-slate-600"><li>Select a sport and find a scheduled match.</li><li>Choose an available market and odds to add it to your slip.</li><li>Enter your stake and review the potential return.</li><li>Place your bet and keep your ticket verification code.</li><li>Check My Bets to follow open tickets and settled results.</li></ol><p className="mt-4 text-xs text-slate-500">18+ only. Set a budget and play responsibly.</p><button type="button" onClick={()=>setHelpOpen(false)} className="nx-btn-primary mt-5 w-full py-3">Got it</button></div></div>}
    </>}
    {activeSection === "home" && <section className="space-y-3"><div className="flex items-center justify-between"><h2 className="text-lg font-black text-slate-900">Starting next</h2><span className="text-xs text-slate-500">Upcoming fixtures</span></div><div className="flex gap-3 overflow-x-auto pb-2">{startingNext.map(event=><article key={event.id} className="w-[260px] shrink-0 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900"><div className="text-[10px] font-bold uppercase tracking-wider text-cyan-800">{event.league||"Scheduled match"}</div><div className="mt-1 text-[11px] text-slate-500">{new Date(event.kickoff_at).toLocaleString([], {day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})}</div><button type="button" onClick={()=>{setSelectedMatch(event);setExpanded(c=>({...c,[event.id]:true}));}} className="my-3 grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-left"><div className="min-w-0 flex flex-col items-center gap-1"><TeamLogo name={event.home} logoUrl={event.home_logo_url} size={34}/><span className="w-full truncate text-center text-xs font-bold">{event.home}</span></div><span className="text-[10px] font-black text-cyan-800">VS</span><div className="min-w-0 flex flex-col items-center gap-1"><TeamLogo name={event.away} logoUrl={event.away_logo_url} size={34}/><span className="w-full truncate text-center text-xs font-bold">{event.away}</span></div></button><div className="grid grid-cols-3 gap-2">{[{key:"home",label:"1"},{key:"draw",label:"X"},{key:"away",label:"2"}].map(item=><button key={item.key} type="button" disabled={!!event.simulated || event.odds?.[item.key]==null} onClick={()=>toggleSelection(event,"match_result",item.key)} className="rounded-lg border border-slate-200 bg-slate-50 py-2 text-center dark-aware-odds"><span className="block text-[10px] text-slate-500">{item.label}</span><b className="font-mono text-xs">{event.odds?.[item.key]!=null?Number(event.odds[item.key]).toFixed(2):"—"}</b></button>)}</div></article>)}{!startingNext.length&&<div className="w-full rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">No scheduled fixtures are available yet.</div>}</div></section>}
    <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-black text-slate-900">{filter === "all" ? "All Sports" : filter}</h2><span className="text-xs font-mono text-slate-500">{visible.length + visibleVirtual.length} events</span></div>
    <div className="flex flex-wrap gap-2">{sports.map(s=>{const label=s==="all"?"All sports":s;const symbol=s==="all"?"🏅":s==="Football"?"⚽":s==="Basketball"?"🏀":s==="Tennis"?"🎾":"🏟️";return <button key={s} onClick={()=>setFilter(s)} aria-label={`Filter ${label}`} className={`rounded-full px-4 py-2 text-xs font-bold border inline-flex items-center gap-2 ${filter===s?"bg-[#00E5FF] text-black border-[#00E5FF]":"border-white/10 text-[#A29DBE]"}`}><span aria-hidden="true" className="text-sm leading-none">{symbol}</span><span>{label}</span></button>})}</div>
    {loading?<div className="nx-card p-8 text-center">Loading matches...</div>:<div className="grid grid-cols-1 lg:grid-cols-2 gap-4">{visible.map(e=><Card key={e.id} event={e}/>)}{visibleVirtual.map(e=><Card key={e.id} event={{...e,sport:"Virtual Football"}} isVirtual/>)}{!visible.length&&!visibleVirtual.length&&<div className="nx-card p-8 text-center lg:col-span-2"><Search size={22} className="mx-auto text-[#00E5FF] mb-2"/><p className="font-bold">{filter!=="all"&&["Basketball","Tennis"].includes(filter)?`No ${filter.toLowerCase()} matches scheduled at the moment`:"No matches found"}</p><p className="text-xs text-[#A29DBE] mt-1">{filter!=="all"&&["Basketball","Tennis"].includes(filter)?"Please check back when an event has been scheduled.":"Try resetting your sport or schedule filter to view all upcoming games."}</p><button type="button" onClick={()=>{setFilter("all");onResetSection?.();}} className="mt-5 rounded-xl bg-[#0e7490] px-5 py-3 text-sm font-bold text-white">Reset Filters</button></div>}</div>}
    {activeSection==="home" && <HomeFooter />}
    <div className={`fixed z-40 ${myBetOpen?"w-[min(430px,calc(100vw-1.5rem))]":"w-16"}`} style={myBetPosition ? {left:myBetPosition.x,top:myBetPosition.y,right:"auto",bottom:"auto",touchAction:"none"} : {right:12,bottom:76,touchAction:"none"}}>
      <div className="nx-card border-2 border-[#00E5FF]/50 shadow-2xl">
        <button type="button" onClick={()=>setMyBetOpen(v=>!v)} aria-expanded={myBetOpen} className="w-full p-4 flex items-center justify-between text-left hover:bg-white/[0.03] transition-colors">
          <div className={`flex items-center ${myBetOpen?"gap-3":"justify-center"} min-w-0`}><span className="relative block w-12 h-12 shrink-0"><img src="/my-bet-slip-icon.jpeg" alt="My Bet" className="w-12 h-12 object-contain rounded-md"/><span className="absolute -right-1 -top-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#079BEA] border border-white text-white text-[10px] font-black flex items-center justify-center shadow">{loadedTicket?.selections?.length ?? selections.length}</span></span>{myBetOpen&&<span className="min-w-0"><span className="block text-xs font-black uppercase tracking-wider text-[#00E5FF]">My Bet</span><b className="block truncate">{loadedTicket?.bet_type || (selections.length>1 ? "Multiple" : selections.length===1 ? "Singles" : "No selection")}</b><span className="block text-[10px] text-[#6E688D] mt-1">Tap to close</span></span>}</div>
          {myBetOpen&&<div className="flex items-center gap-2"><ChevronDown size={18}/></div>}
        </button>
        {myBetOpen && <>
        <div className="px-4 pt-3">
          <form onSubmit={e=>{e.preventDefault();loadCode()}} className="flex gap-2">
            <input value={bookingCode} onChange={e=>setBookingCode(e.target.value.toUpperCase())} placeholder="Load booking code" aria-label="Load booking code into My Bet" className="min-w-0 flex-1 rounded-lg bg-black/20 border border-white/10 px-2 py-2 text-xs"/>
            <button type="submit" disabled={busy||!bookingCode.trim()} className="rounded-lg bg-[#00E5FF] text-black px-3 text-xs font-black">Load</button>
          </form>
        </div>
        <div className="px-4 py-3 max-h-56 overflow-y-auto space-y-2">
          {(loadedTicket?.selections || selections).map((x,i)=>{
            const ev = all.find(e=>String(e.id)===String(x.event_id));
            const home = x.home || ev?.home || "Home";
            const away = x.away || ev?.away || "Away";
            return <div key={String(x.event_id)+String(i)} className="team-names-only rounded-xl bg-black/20 border border-white/10 p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                <div className="min-w-0 font-bold text-xs truncate">{home}</div>
                <span className="text-[10px] font-black text-[#FFD700]">VS</span>
                <div className="min-w-0 font-bold text-xs text-right truncate">{away}</div>
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]"><span className="text-[#A29DBE]">{marketLabel(x.market,x.selection)}</span><b className="text-[#00E5FF]">@ {Number(x.odds).toFixed(2)}</b></div>
            </div>
          })}
          {!selections.length&&!loadedTicket&&<div className="text-xs text-[#6E688D] py-2">Tap a market to add it here.</div>}
        </div>
        <div className="p-4 border-t border-white/10 grid grid-cols-2 gap-2 text-sm">
          <div><span className="text-[10px] text-[#A29DBE] block">Total Stake</span><input value={stake} onChange={e=>setStake(e.target.value)} type="number" min="0" className="w-full rounded-lg bg-[#221c46] border border-white/10 px-2 py-2" placeholder="0.00"/></div>
          <div><span className="text-[10px] text-[#A29DBE] block">Total Odds</span><b className="block py-2">{totalOdds.toFixed(2)}</b></div>
          <div className="col-span-2 flex justify-between"><span>Potential Win</span><b className="text-[#00FF87]">{money(potential)}</b></div>
        </div>
        <div className="p-4 pt-0 grid grid-cols-2 gap-2"><button disabled={busy||!selections.length} onClick={createBooking} className="rounded-lg border border-[#FFD700]/40 bg-[#FFD700]/10 py-2 text-xs font-black text-[#FFD700]"><Ticket size={14} className="inline mr-1"/>Book Bet</button><button disabled={busy||(!selections.length&&!loadedTicket)} onClick={placeTicket} className="nx-btn-primary py-2 text-xs font-black">Place Bet</button></div>
        {loadedTicket?.booking_code&&<div className="px-4 pb-5"><div className="rounded-xl border-2 border-[#FFD700]/60 bg-[#FFD700]/10 p-4 text-center shadow-[0_0_24px_rgba(255,215,0,0.12)]"><div className="text-[10px] font-black uppercase tracking-[0.22em] text-[#A29DBE]">Verify Code</div><div className="mt-2 text-3xl sm:text-4xl md:text-5xl font-black tracking-[0.18em] text-[#FFD700] leading-none break-all">{loadedTicket.booking_code}</div><div className="mt-2 text-[10px] font-semibold text-[#A29DBE]">Save this code to load this booking later</div></div></div>}
        {user?.total_deposited===0&&(selections.length>0||loadedTicket?.selections?.length>0)&&<button onClick={()=>window.dispatchEvent(new CustomEvent("nexus:go-wallet"))} className="mx-4 mb-4 w-[calc(100%-2rem)] rounded-lg bg-[#FFD700]/10 border border-[#FFD700]/30 py-2 text-xs font-bold text-[#FFD700]"><WalletCards size={14} className="inline mr-1"/>Go to deposit</button>}
        </>}
      </div>
    </div>
      {placedBetSummary&&<div className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-5" role="dialog" aria-modal="true" aria-label="Bet placed successfully">
        <div className="w-full sm:max-w-xl bg-white text-[#26232F] rounded-t-[28px] sm:rounded-[28px] shadow-2xl overflow-hidden">
          <div className="relative px-6 pt-8 pb-5 sm:px-8 sm:pt-10 text-center">
            <button type="button" onClick={()=>setPlacedBetSummary(null)} className="absolute right-5 top-5 text-[#666] hover:text-black" aria-label="Close"><X size={28}/></button>
            <div className="mx-auto w-24 h-24 rounded-full bg-[#00C875] flex items-center justify-center shadow-lg"><span className="text-white text-6xl font-black leading-none">✓</span></div>
            <h2 className="mt-6 text-3xl sm:text-4xl font-black">Bet Placed Successfully!</h2>
            <p className="mt-2 text-sm text-[#777]">Your bet has been placed and is now available in Open Bets.</p>
          </div>
          <div className="mx-5 sm:mx-8 mb-5 rounded-2xl border border-[#E8E8E8] bg-[#FAFAFA] overflow-hidden">
            <div className="px-5 py-4 flex items-center justify-between border-b border-[#E5E5E5]"><span className="text-base text-[#666]">Bet Type</span><b className="text-base">{placedBetSummary.bet_type}</b></div>
            <div className="px-5 py-4 flex items-center justify-between border-b border-[#E5E5E5]"><span className="text-base text-[#666]">Verify Code</span><b className="text-xl sm:text-2xl tracking-wider">{placedBetSummary.verify_code || placedBetSummary.booking_code}</b></div>
            <div className="px-5 py-4 flex items-center justify-between border-b border-[#E5E5E5]"><span className="text-base text-[#666]">Stake</span><b className="text-lg">{money(placedBetSummary.stake)}</b></div>
            <div className="px-5 py-4 flex items-center justify-between border-b border-[#E5E5E5]"><span className="text-base text-[#666]">Total Bonus</span><b className="text-lg">+₵0.00</b></div>
            <div className="px-5 py-5 flex items-center justify-between"><span className="text-base text-[#666]">Total Return</span><b className="text-xl sm:text-2xl text-[#00A866]">{money(placedBetSummary.potential_win)}</b></div>
          </div>
          <div className="grid grid-cols-2 gap-3 px-5 sm:px-8 pb-7">
            <button type="button" onClick={()=>setPlacedBetSummary(null)} className="rounded-2xl py-4 bg-[#FFD21F] text-black font-black text-lg">OK</button>
            <button type="button" onClick={()=>{setPlacedBetSummary(null);window.dispatchEvent(new CustomEvent("nexus:open-bets"))}} className="rounded-2xl py-4 border-2 border-[#FFD21F] text-black font-black text-lg">Open Bets</button>
          </div>
        </div>
      </div>}
  </div>;
}
