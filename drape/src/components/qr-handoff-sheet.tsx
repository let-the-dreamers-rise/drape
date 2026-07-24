"use client";
/* eslint-disable @next/next/no-img-element -- QR code is a generated data URL. */

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, LoaderCircle, Smartphone, X } from "lucide-react";

type Handoff = { mobileUrl: string; expiresAt: string };

export function QrHandoffSheet({ tenantId, productId, title, onClose }: { tenantId: string; productId: string; title: string; onClose: () => void }) {
  const [handoff, setHandoff] = useState<Handoff | null>(null);
  const [qr, setQr] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function create() {
      try {
        const response = await fetch("/api/try-on/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantId, productId }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not create a phone try-on link.");
        const image = await QRCode.toDataURL(data.mobileUrl, { width: 288, margin: 1, color: { dark: "#162f28", light: "#fffdf7" } });
        if (!cancelled) { setHandoff(data); setQr(image); }
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not create a phone try-on link.");
      }
    }
    create();
    return () => { cancelled = true; };
  }, [tenantId, productId]);

  async function copyLink() {
    if (!handoff) return;
    await navigator.clipboard?.writeText(handoff.mobileUrl);
    setCopied(true);
  }

  return <section className="qr-sheet" aria-label="Phone try-on handoff">
    <button aria-label="Close phone try-on" className="round-action" onClick={onClose}><X size={18}/></button>
    <span className="stylist-eyebrow"><Smartphone size={14}/> Phone handoff</span>
    <h2>Try {title} on your phone.</h2>
    <p>Scan this private code with your phone. It opens one temporary try-on session and expires in 15 minutes.</p>
    {error ? <p className="qr-error">{error}</p> : !qr ? <div className="qr-loading"><LoaderCircle className="spin" size={18}/> Preparing your private link…</div> : <><img className="qr-code" src={qr} alt="QR code for a temporary mobile try-on"/><p className="qr-privacy">Your photo stays on the device until you choose to generate. Drape does not save the source photo.</p><button className="qr-copy" onClick={copyLink}>{copied ? <><Check size={16}/> Link copied</> : <><Copy size={16}/> Copy private link</>}</button></>}
  </section>;
}
