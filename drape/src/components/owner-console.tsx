"use client";
/* eslint-disable @next/next/no-img-element -- owner catalogue previews use runtime Storage URLs. */

import { ChangeEvent, useRef, useState } from "react";
import { ArrowUpRight, CheckCircle2, Circle, ImagePlus, LoaderCircle, PlusCircle, Store, UserRound } from "lucide-react";
import { firebaseToken, signInWithGoogle } from "@/lib/firebase-client";

type Item = { id?: string; name: string; price: string; image: string; status: "Draft" | "Published" | "Sample" };
const sampleCollection: Item[] = [
  { name: "Emerald Wrap", price: "Set your price", image: "/catalog/emerald-wrap.png", status: "Sample" },
  { name: "Ivory Midi", price: "Set your price", image: "/catalog/ivory-midi.png", status: "Sample" },
  { name: "Carmine Evening", price: "Set your price", image: "/catalog/carmine-evening.png", status: "Sample" },
];

export function OwnerConsole() {
  const uploadInput = useRef<HTMLInputElement>(null);
  const [catalogue, setCatalogue] = useState<Item[]>(sampleCollection);
  const [message, setMessage] = useState("");
  const [token, setToken] = useState("");
  const [running, setRunning] = useState(false);
  const [tenantId, setTenantId] = useState("atelier-noor");
  const [shopName, setShopName] = useState("Atelier Noor");
  const [signedInName, setSignedInName] = useState("");

  async function signedFetch(url: string, init: RequestInit) {
    if (!token) throw new Error("Sign in with Google before managing this boutique.");
    const response = await fetch(url, { ...init, headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...init.headers } });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "The request could not complete.");
    return data;
  }

  async function signIn() {
    try {
      const signedIn = await signInWithGoogle();
      const nextToken = await firebaseToken(signedIn.user);
      const createTenant = async (requestedSlug: string) => {
        const response = await fetch("/api/me/bootstrap", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${nextToken}` }, body: JSON.stringify({ shopName, requestedSlug }) });
        return { response, data: await response.json() };
      };
      let { response, data } = await createTenant(tenantId);
      // The polished default should never make a second boutique owner appear unable to log in.
      // A typed custom URL still stays under the owner's control; only the untouched demo URL gets a safe suffix.
      if (!response.ok && data.error?.includes("already taken") && tenantId === "atelier-noor") {
        const suffix = signedIn.user.uid.slice(0, 6).toLowerCase();
        ({ response, data } = await createTenant(`atelier-noor-${suffix}`));
      }
      if (!response.ok) throw new Error(data.error);
      setToken(nextToken); setTenantId(data.tenant.slug); setSignedInName(signedIn.user.displayName?.split(" ")[0] || "there");
      setMessage(`Your atelier is ready at /s/${data.tenant.slug}. Add a dress to begin your first collection.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Google sign-in failed."); }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; if (!file) return;
    setRunning(true); setMessage("");
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = await signedFetch("/api/ai/catalogue", { method: "POST", body: JSON.stringify({ imageBase64: String(reader.result).split(",")[1], mimeType: file.type, tenantId }) });
        setCatalogue(items => [{ id: data.item.id, name: data.item.title, price: data.item.priceCents ? `$${data.item.priceCents / 100}` : "Set your price", image: String(reader.result), status: "Draft" }, ...items.filter(item => item.status !== "Sample")]);
        setMessage("Your dress has been analysed. Review it below, then publish when it is ready.");
      } catch (error) { setMessage(error instanceof Error ? error.message : "Catalogue analysis failed."); }
      finally { setRunning(false); }
    };
    reader.readAsDataURL(file);
  }

  async function publish(item: Item) {
    try {
      if (!item.id) throw new Error("Add a real dress before publishing.");
      await signedFetch(`/api/tenant/catalogue/${item.id}`, { method: "PATCH", body: JSON.stringify({ tenantId, status: "published" }) });
      setCatalogue(items => items.map(existing => existing.id === item.id ? { ...existing, status: "Published" } : existing));
      setMessage(`${item.name} is now live in your Reels storefront.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not publish this dress."); }
  }

  const realItems = catalogue.filter(item => item.status !== "Sample");
  return <div className="atelier-shell"><header className="atelier-header"><div className="atelier-brand"><b>Drape</b><nav><a className="selected">Overview</a><a>Catalogue</a><a>Reels</a><a>Orders</a></nav></div><div className="atelier-account"><a className="store-preview" href={`/s/${tenantId}`} target="_blank"><Store size={15}/> Preview storefront</a><button className="atelier-profile" onClick={signIn}><span><b>{token ? shopName : "Your atelier"}</b><small>{token ? "Owner session" : "Sign in to begin"}</small></span><i><UserRound size={17}/></i></button></div></header><main className="atelier-main"><div className="atelier-layout"><section className="atelier-primary"><div className="atelier-intro"><span>{new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}</span><div><h1>{token ? `Welcome back, ${signedInName || "there"}.` : "Your next collection starts here."}</h1><button onClick={()=>uploadInput.current?.click()}><PlusCircle size={17}/> Add a dress</button></div><p>Curate an elegant, shoppable Reels storefront from your own editorial dress imagery.</p></div><input ref={uploadInput} className="atelier-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={upload}/>{message && <div className="atelier-message">{message}</div>}<div className="atelier-grid"><button className="atelier-upload" onClick={()=>uploadInput.current?.click()}>{running ? <LoaderCircle className="spin"/> : <ImagePlus/>}<b>{running ? "Reading the dress…" : "Add a dress"}</b><span>Upload an editorial image. Gemini builds the product draft and reel copy.</span></button>{catalogue.slice(0,3).map((item,index)=><article className={`atelier-dress dress-${index}`} key={`${item.name}-${index}`}><img src={item.image} alt={item.name}/><div className={index === 0 ? "dress-dark-caption" : "dress-caption"}><div><small>{item.status === "Published" ? "Published" : item.status === "Draft" ? "AI draft" : "Your collection"}</small><h2>{item.name}</h2><p>{item.price}</p></div>{item.status === "Draft" && <button onClick={()=>publish(item)}>Review & publish <ArrowUpRight size={14}/></button>}{item.status === "Published" && <i/>}</div></article>)}</div>{!token && <div className="atelier-setup"><label>Boutique name<input value={shopName} onChange={event=>setShopName(event.target.value)} /></label><label>Store URL<input value={tenantId} onChange={event=>setTenantId(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g,""))} /></label><button onClick={signIn}>Create your atelier</button></div>}{realItems.length > 0 && <div className="atelier-activity"><span>Latest atelier activity</span><p>{realItems[0]?.name} is ready for your editorial review.</p></div>}</section><aside className="atelier-rail"><section><h2>Publication</h2><div className="atelier-check"><CheckCircle2/><div><b>{token ? "Identity verified" : "Sign in to verify"}</b><span>{token ? "Google session active" : "Google authentication"}</span></div></div><div className="atelier-check"><Circle/><div><b>Boutique details</b><span>Choose a distinctive storefront URL</span></div></div><div className="atelier-check"><Circle/><div><b>Payment method</b><span>UPI or PayPal when you are ready</span></div></div><button className="atelier-publish" onClick={()=>realItems[0] ? publish(realItems[0]) : uploadInput.current?.click()}>{realItems.length ? "Publish first dress" : "Begin your collection"}</button></section><section className="atelier-trial"><h2>Trial status</h2><div><b>2 days remaining</b><span>Begins at sign-in</span></div><i><em/></i><p>Keep the storefront live with Drape Pro after your complimentary trial.</p></section></aside></div></main></div>;
}
