import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Radio } from "lucide-react";

const slides = [
  { src: "/live-now-banner.jpeg", alt: "Live in-play sports markets", kicker: "LIVE IN-PLAY MARKETS", title: "Dynamic odds and cashout as the match unfolds", action: "Open live matches", target: "live" },
  { src: "/football-every-day-banner.jpeg", alt: "Football every day", kicker: "FOOTBALL EVERY DAY", title: "Find your next match and back your team", action: "See today's games", target: "today" },
  { src: "/champion-banner.jpeg", alt: "Featured boosted odds", kicker: "FEATURED MARKETS", title: "Explore more ways to follow the action", action: "Explore fixtures", target: "home" },
  { src: "/nexusbet-feature-banner.jpeg", alt: "NexusPro sports promotions", kicker: "NEXUSPRO SPORTSBOOK", title: "Your sports action, all in one place", action: "Browse matches", target: "home" },
];

export default function HeroCarousel() {
  const [active, setActive] = useState(0);
  useEffect(() => { const timer = window.setInterval(() => setActive((current) => (current + 1) % slides.length), 6500); return () => window.clearInterval(timer); }, []);
  const go = (direction) => setActive((current) => (current + direction + slides.length) % slides.length);
  const current = slides[active];
  const open = () => window.dispatchEvent(new CustomEvent(current.target === "live" ? "nexus:open-live" : current.target === "today" ? "nexus:open-today" : "nexus:open-home"));
  return <section className="nx-card nx-hero-carousel overflow-hidden" aria-label="Featured promotions">
    <div className="nx-hero-carousel-track">
      {slides.map((slide, index) => <img key={slide.src} src={slide.src} alt={slide.alt} className={`nx-hero-carousel-slide ${index === active ? "is-active" : ""}`} aria-hidden={index !== active} draggable="false" />)}
      <div className="nx-hero-shade"/>
      <div className="nx-hero-copy" key={active}><div className="nx-hero-kicker"><Radio size={13}/>{current.kicker}</div><h1>{current.title}</h1><button type="button" onClick={open} className="nx-hero-cta">{current.action}</button></div>
      <button type="button" className="nx-hero-arrow nx-hero-arrow-left" onClick={() => go(-1)} aria-label="Previous banner"><ChevronLeft size={22}/></button>
      <button type="button" className="nx-hero-arrow nx-hero-arrow-right" onClick={() => go(1)} aria-label="Next banner"><ChevronRight size={22}/></button>
      <div className="nx-hero-dots" role="group" aria-label="Choose promotion">{slides.map((slide,index)=><button key={slide.src} type="button" onClick={()=>setActive(index)} className={`nx-hero-dot ${index===active?"is-active":""}`} aria-label={`Show banner ${index+1}`} aria-pressed={index===active}/>)}</div>
    </div>
  </section>;
}
