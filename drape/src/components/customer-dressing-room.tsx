"use client";
/* eslint-disable @next/next/no-img-element -- private camera frames and AI outputs are runtime data URLs. */

import { useMemo, useState } from "react";
import { ArrowRight, Check, ChevronDown, LoaderCircle, ScanLine, ShieldCheck, Sparkles, X } from "lucide-react";
import { LiveCameraScan } from "@/components/live-camera-scan";

type Dress = { id: string; title: string; priceCents?: number | null; image?: string; note?: string };
type Look = { title: string; direction: string; product_ids: string[]; note: string };
type Result = { photo_preflight: { ready: boolean; guidance: string; visual_cues: string[] }; looks: Look[] };
const occasions = [{ id: "evening", label: "Evening" }, { id: "date_night", label: "Date" }, { id: "wedding_guest", label: "Wedding" }, { id: "work_event", label: "Work" }, { id: "weekend", label: "Weekend" }] as const;

export function CustomerDressingRoom({ shop, dresses, onExit }: { shop: string; dresses: Dress[]; onExit: () => void }) {
  const [phase, setPhase] = useState<"intake" | "syncing" | "clash">("intake");
  const [photo, setPhoto] = useState(""); const [consent, setConsent] = useState(false); const [occasion, setOccasion] = useState<(typeof occasions)[number]["id"]>("evening"); const [result, setResult] = useState<Result | null>(null); const [selected, setSelected] = useState<[string, string]>(["", ""]); const [renders, setRenders] = useState<Record<string, string>>({}); const [rendering, setRendering] = useState(false); const [error, setError] = useState("");
  const byId = useMemo(() => new Map(dresses.map(dress => [dress.id, dress])), [dresses]);
  const choice = (side: 0 | 1) => byId.get(selected[side]);
  function capturePhoto(dataUrl: string) { setPhoto(dataUrl); setConsent(false); setError(""); }
  async function sync() {
    if (!photo || !consent) return; setPhase("syncing"); setError("");
    try {
      const response = await fetch("/api/ai/dressing-room", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantId: shop, privatePhotoBase64: photo.split(",")[1], privatePhotoMimeType: "image/jpeg", hasPhotoConsent: true, occasion }) });
      const data = await response.json() as Result & { error?: string }; if (!response.ok) throw new Error(data.error || "The styling room is unavailable.");
      const looks = data.looks.filter(look => look.product_ids.some(id => byId.has(id))).slice(0, 2); if (looks.length < 2) throw new Error("This boutique needs at least two published dresses for Reel Clash.");
      const left = looks[0].product_ids.find(id => byId.has(id)); const right = looks[1].product_ids.find(id => byId.has(id)); if (!left || !right) throw new Error("The stylist could not find two available contenders.");
      setResult({ ...data, looks }); setSelected([left, right]); setPhase("clash");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The styling room is unavailable."); setPhase("intake"); }
  }
  async function renderClash() {
    const left = choice(0); const right = choice(1); if (!photo || !left || !right) return; setRendering(true); setError("");
    try {
      for (const dress of [left, right]) {
        const ticket = await fetch("/api/try-on/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantId: shop, productId: dress.id }) }); const session = await ticket.json(); if (!ticket.ok) throw new Error(session.error || "Could not create a private try-on.");
        const response = await fetch("/api/try-on", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantId: shop, productId: dress.id, sessionToken: session.token, personImageBase64: photo.split(",")[1], personMimeType: "image/jpeg", hasPhotoConsent: true }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Live try-on could not complete.");
        const bytes = data.output?.bytesBase64Encoded ?? data.output?.image?.bytesBase64Encoded; if (!bytes) throw new Error("The live try-on completed without a displayable image."); setRenders(previous => ({ ...previous, [dress.id]: `data:image/png;base64,${bytes}` }));
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Live try-on could not complete."); } finally { setRendering(false); }
  }
  const contender = (dress: Dress, side: 0 | 1, look: Look) => { const image = renders[dress.id] || dress.image; return <article key={dress.id} className={`clash-card ${selected[side] === dress.id ? "picked" : ""}`} onClick={() => setSelected(side === 0 ? [dress.id, selected[1]] : [selected[0], dress.id])}><img src={image} alt={dress.title}/><span>{selected[side] === dress.id ? <Check size={15}/> : ""}</span><div><small>{dress.note || look.note}</small><h2>{dress.title}</h2><p>{renders[dress.id] ? "Your live try-on" : "Tap to compare"}</p></div></article>; };
  if (phase === "syncing") return <main className="room-shell"><section className="room-sync"><img src={photo} alt="Private camera frame"/><div><span className="kicker">Drape vision sync</span><h1>Building your two-way edit.</h1><p>Reading only colour, lighting, occasion and styling mood. No body measurements, identity profile, or saved source frame.</p><LoaderCircle className="spin" size={26}/></div></section></main>;
  if (phase === "clash" && result) return <main className="room-shell clash-shell"><header className="clash-head"><button onClick={onExit}><X size={17}/> Close room</button><div><span className="kicker">Your personal edit</span><h1>Reel Clash</h1></div><button className="clash-render" disabled={rendering} onClick={renderClash}>{rendering ? <><LoaderCircle className="spin" size={15}/> Rendering two looks…</> : <><Sparkles size={15}/> Render me in both</>}</button></header><p className="clash-guidance"><ShieldCheck size={15}/>{result.photo_preflight.guidance} {result.photo_preflight.visual_cues.join(" · ")}</p><section className="clash-grid"><div className="clash-lane"><div className="lane-label"><span>Look 01</span><b>{result.looks[0].title}</b><small>{result.looks[0].direction}</small></div><div className="lane-scroll">{result.looks[0].product_ids.map(id => { const dress = byId.get(id); return dress ? contender(dress, 0, result.looks[0]) : null; })}</div></div><div className="vs-mark"><i>VS</i><span>scroll independently</span></div><div className="clash-lane"><div className="lane-label"><span>Look 02</span><b>{result.looks[1].title}</b><small>{result.looks[1].direction}</small></div><div className="lane-scroll">{result.looks[1].product_ids.map(id => { const dress = byId.get(id); return dress ? contender(dress, 1, result.looks[1]) : null; })}</div></div></section>{error && <p className="room-error">{error}</p>}<footer className="clash-footer"><span><ChevronDown size={15}/> Swipe each side to change its contender</span><button onClick={onExit}>Explore every dress <ArrowRight size={16}/></button></footer></main>;
  return <main className="room-shell"><section className="room-intake"><button className="room-skip" onClick={onExit}>Skip to boutique <ArrowRight size={15}/></button><span className="kicker">Drape live dressing room</span><h1>Find the look<br/><i>that feels like you.</i></h1><p>Start with a live camera scan. Your stylist turns that one consented frame into a two-way Reel Clash.</p>{photo ? <div className="room-captured"><img src={photo} alt="Captured live camera frame"/><button onClick={() => { setPhoto(""); setConsent(false); }}>Rescan live</button></div> : <LiveCameraScan onCapture={capturePhoto}/>}<div className="room-occasions">{occasions.map(item => <button key={item.id} className={occasion === item.id ? "selected" : ""} onClick={() => setOccasion(item.id)}>{item.label}</button>)}</div>{photo && <label className="room-consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)}/><span>I consent to use this one live frame for a temporary styling session and live try-on. Drape will not store the source frame.</span></label>}<button className="room-sync-button" disabled={!photo || !consent} onClick={sync}><ScanLine size={17}/> Sync my style</button>{error && <p className="room-error">{error}</p>}<small><ShieldCheck size={14}/> Camera frames stay on this device until you explicitly sync one.</small></section></main>;
}
