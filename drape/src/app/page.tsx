import Link from "next/link";

export default function Home() {
  return <main className="landing"><nav><b>Drape</b><div><Link href="/s/atelier-noor">Customer storefront</Link><Link href="/app">Boutique console</Link><Link href="/admin">Platform admin</Link></div></nav><section><span className="kicker">AI-operated commerce for independent boutiques</span><h1>Turn every dress into a shoppable, scrollable try-on experience.</h1><p>Drape is one product with three protected surfaces: a public storefront, a tenant&apos;s operations console, and a platform-only admin console.</p><div className="actions"><Link className="button primary" href="/s/atelier-noor">Open live storefront</Link><Link className="button" href="/app">Run the boutique</Link></div></section></main>;
}
