"use client";
/* eslint-disable @next/next/no-img-element -- QR session and generated preview are runtime data URLs. */

import { ChangeEvent, useEffect, useState } from "react";
import { Camera, LoaderCircle, ScanLine } from "lucide-react";

type Session = { tenantId: string; productId: string; title: string; imageUrl: string; expiresAt: string };
const dataUrl = (file: File) => new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file); });

export function MobileTryOn({ token }: { token: string }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [consent, setConsent] = useState(false);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/try-on/session/${encodeURIComponent(token)}`).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "This link is unavailable.");
      setSession(data);
    }).catch(reason => setMessage(reason instanceof Error ? reason.message : "This link is unavailable.")).finally(() => setLoading(false));
  }, [token]);

  async function render(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !session || !consent) return;
    setRunning(true); setResult(null); setMessage("");
    try {
      const personImageBase64 = (await dataUrl(file)).split(",")[1];
      const response = await fetch("/api/try-on", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tenantId: session.tenantId, productId: session.productId, sessionToken: token, personImageBase64, personMimeType: file.type, hasPhotoConsent: true }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Virtual try-on could not complete.");
      const output = data.output?.bytesBase64Encoded ?? data.output?.image?.bytesBase64Encoded;
      if (!output) throw new Error("The try-on service finished without an image. Please try once more.");
      setResult(`data:image/png;base64,${output}`);
      setMessage("Your private live try-on is ready. It is not saved to the boutique.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Virtual try-on could not complete.");
    } finally { setRunning(false); }
  }

  if (loading) return <main className="phone-try-on"><div className="phone-card"><LoaderCircle className="spin" size={22}/> Loading your private try-on…</div></main>;
  if (!session) return <main className="phone-try-on"><div className="phone-card"><span className="kicker">Drape private link</span><h1>This try-on link has ended.</h1><p>{message || "Return to the dress and scan a new code."}</p></div></main>;
  return <main className="phone-try-on"><section className="phone-card"><span className="kicker">Drape private try-on</span><h1>{session.title}</h1><p>Use a clear, full-length photo. The live render is generated for this session only.</p><img className="phone-dress" src={session.imageUrl} alt={session.title}/>{result && <img className="phone-result" src={result} alt={`Virtual try-on of ${session.title}`}/>}<label className="phone-consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)}/><span>I consent to use this photo for a temporary virtual try-on. It will not be stored by Drape.</span></label><label className={`phone-upload ${consent && !running ? "ready" : ""}`}>{running ? <><LoaderCircle className="spin" size={18}/> Generating live try-on…</> : <><Camera size={18}/> Choose photo & try on</>}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={!consent || running} onChange={render}/></label>{message && <p className="phone-message">{message}</p>}<p className="phone-expiry"><ScanLine size={14}/> Link expires {new Date(session.expiresAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p></section></main>;
}
