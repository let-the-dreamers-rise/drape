"use client";

import { useMemo, useState } from "react";
import { LiveCameraMirror } from "@/components/live-camera-scan";

type Dress = { id: string; title: string; priceCents?: number | null; image?: string; note?: string; material?: string; color?: string };

export function CustomerDressingRoom({ dresses, initialDressId, onExit }: { shop: string; dresses: Dress[]; initialDressId?: string; onExit: () => void }) {
  const liveDresses = useMemo(() => dresses.filter(dress => dress.image), [dresses]);
  const [selectedId, setSelectedId] = useState("");

  if (!liveDresses.length) return <main className="room-shell"><section className="room-intake"><button className="room-skip" onClick={onExit}>Close</button><span className="kicker">Drape live mirror</span><h1>No dresses<br/><i>ready yet.</i></h1><p>This boutique needs at least one published dress before the mirror can start.</p></section></main>;

  return <main className="room-shell mirror-shell"><LiveCameraMirror dresses={liveDresses} selectedId={selectedId || initialDressId || liveDresses[0].id} onSelect={setSelectedId} onExit={onExit}/></main>;
}
