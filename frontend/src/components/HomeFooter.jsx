import React from "react";
import { Trophy } from "lucide-react";

const footerAction = (action) => window.dispatchEvent(new CustomEvent("nexus:footer-action", { detail: action }));

export default function HomeFooter() {
  return <footer className="nx-home-footer mt-8 -mx-3 sm:mx-0">
    <section className="nx-grand-winners" aria-label="Grand Prize Winners">
      <div className="flex items-center justify-between px-4 sm:px-6 pt-5 pb-3"><h2 className="text-xl font-black text-slate-900">Grand Prize Winners</h2><span className="text-[10px] font-bold tracking-wider text-slate-400">WINNER FEED</span></div>
      <div className="mx-4 sm:mx-6 mb-5 flex min-h-[104px] items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-slate-600"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700"><Trophy size={22}/></span><div><b className="block text-sm text-slate-800">Verified winner updates</b><p className="mt-1 text-xs">Winner announcements will appear here when verified feed data is connected.</p></div></div>
    </section>
    <section className="nx-footer-branding">
      <div className="nx-footer-wordmark mb-4">Nexus<span>Pro</span></div>
      <p className="nx-responsible-copy">Betting is for adults aged 18 and over. Set a budget before you play and never stake money you need for other things.</p>
      <nav className="grid grid-cols-2 gap-x-8 gap-y-3 border-b border-slate-200 pb-5 text-sm" aria-label="Footer links">
        <button type="button" onClick={() => footerAction("how-to-play")} className="text-left text-slate-700 hover:text-cyan-800">How to play</button>
        <button type="button" onClick={() => footerAction("load-code")} className="text-left text-slate-700 hover:text-cyan-800">Load a code</button>
        <button type="button" onClick={() => footerAction("my-bets")} className="text-left text-slate-700 hover:text-cyan-800">My bets</button>
        <button type="button" onClick={() => footerAction("deposit")} className="text-left text-slate-700 hover:text-cyan-800">Deposit</button>
        <button type="button" onClick={() => footerAction("terms")} className="text-left text-slate-700 hover:text-cyan-800">Terms</button>
        <button type="button" onClick={() => footerAction("privacy")} className="text-left text-slate-700 hover:text-cyan-800">Privacy</button>
      </nav>
      <div className="nx-footer-bottom mt-5"><span className="rounded-md border border-slate-300 px-2 py-1 text-sm font-bold">18+</span><span>© {new Date().getFullYear()} NexusPro. Play responsibly.</span></div>
    </section>
  </footer>;
}
