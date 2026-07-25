"use client";
/* eslint-disable @next/next/no-img-element -- mirror overlays and thumbnails use runtime catalogue URLs. */

import { useEffect, useRef, useState } from "react";
import { Camera, LoaderCircle, RotateCcw, ScanLine, ShieldCheck } from "lucide-react";

type ScannerState = "opening" | "scanning" | "framed" | "reframe" | "blocked";
type Landmark = { x: number; y: number; visibility?: number };
type PoseModel = { detectForVideo: (source: HTMLVideoElement, timestamp: number) => { landmarks: Landmark[][] }; close?: () => void };
type MirrorDress = { id: string; title: string; image?: string; note?: string; priceCents?: number | null };
type GarmentFrame = { left: number; top: number; width: number; height: number; confidence: "searching" | "locked" | "adjust" };

export function LiveCameraScan({ onCapture }: { onCapture: (dataUrl: string) => void }) {
  const video = useRef<HTMLVideoElement>(null); const frame = useRef<number | null>(null); const model = useRef<PoseModel | null>(null); const [state, setState] = useState<ScannerState>("opening"); const [message, setMessage] = useState("Opening your camera…");
  useEffect(() => {
    let stream: MediaStream | null = null; let stopped = false;
    async function boot() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1080 }, height: { ideal: 1440 } }, audio: false });
        if (stopped || !video.current) return; video.current.srcObject = stream; await video.current.play();
        const vision = await import("@mediapipe/tasks-vision"); const wasm = await vision.FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm");
        model.current = await vision.PoseLandmarker.createFromOptions(wasm, { baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task" }, runningMode: "VIDEO", numPoses: 1 });
        if (stopped) return; setState("scanning"); setMessage("Stand where we can see your full silhouette");
        const scan = () => {
          const source = video.current; if (!source || stopped) return;
          const poses = model.current?.detectForVideo(source, performance.now()).landmarks[0];
          if (!poses?.length) { setState("scanning"); setMessage("Step into the frame"); }
          else { const visible = poses.filter(point => (point.visibility ?? 1) > .45); const minY = Math.min(...visible.map(point => point.y)); const maxY = Math.max(...visible.map(point => point.y)); const minX = Math.min(...visible.map(point => point.x)); const maxX = Math.max(...visible.map(point => point.x)); const cropped = minY < .025 || maxY > .975 || minX < .025 || maxX > .975; const framed = visible.length > 18 && minY < .32 && maxY > .67 && !cropped; if (framed) { setState("framed"); setMessage("Full-frame scan ready"); } else { setState("reframe"); setMessage(cropped ? "Move back a little" : "Keep your full body in the guide"); } }
          frame.current = requestAnimationFrame(scan);
        }; scan();
      } catch { setState("blocked"); setMessage("Camera access is needed for the live scan. Allow camera permission and reload."); }
    }
    boot(); return () => { stopped = true; if (frame.current) cancelAnimationFrame(frame.current); model.current?.close?.(); stream?.getTracks().forEach(track => track.stop()); };
  }, []);
  function capture() { const source = video.current; if (!source || state !== "framed") return; const canvas = document.createElement("canvas"); canvas.width = source.videoWidth; canvas.height = source.videoHeight; canvas.getContext("2d")?.drawImage(source, 0, 0); onCapture(canvas.toDataURL("image/jpeg", .92)); }
  return <section className="live-scan"><video ref={video} playsInline muted aria-label="Live camera preview"/><div className="scan-overlay"><i/><span className={`scan-status ${state}`}><ScanLine size={14}/>{message}</span></div><div className="scan-bottom"><p><ShieldCheck size={14}/> Runs on this device. Video is never uploaded or saved.</p><button disabled={state !== "framed"} onClick={capture}>{state === "opening" ? <><LoaderCircle className="spin" size={17}/> Starting scan</> : <><Camera size={17}/> Lock my live frame</>}</button></div></section>;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function garmentFrame(points: Landmark[] | undefined): GarmentFrame {
  if (!points?.length) return { left: 28, top: 25, width: 44, height: 56, confidence: "searching" };
  const visible = points.filter(point => (point.visibility ?? 1) > .45);
  const leftShoulder = points[11]; const rightShoulder = points[12]; const leftHip = points[23]; const rightHip = points[24];
  if (!leftShoulder || !rightShoulder || !leftHip || !rightHip || visible.length < 14) return { left: 28, top: 25, width: 44, height: 56, confidence: "searching" };
  const shoulderCenterX = (leftShoulder.x + rightShoulder.x) / 2;
  const shoulderCenterY = (leftShoulder.y + rightShoulder.y) / 2;
  const hipCenterY = (leftHip.y + rightHip.y) / 2;
  const shoulderWidth = Math.abs(leftShoulder.x - rightShoulder.x);
  const torsoHeight = Math.max(.18, hipCenterY - shoulderCenterY);
  const width = clamp(shoulderWidth * 190, 29, 68);
  const height = clamp(torsoHeight * 255, 36, 76);
  const displayCenterX = (1 - shoulderCenterX) * 100;
  const left = clamp(displayCenterX - width / 2, 4, 96 - width);
  const top = clamp((shoulderCenterY - .08) * 100, 7, 86 - height);
  const minY = Math.min(...visible.map(point => point.y)); const maxY = Math.max(...visible.map(point => point.y));
  const cropped = minY < .02 || maxY > .98;
  return { left, top, width, height, confidence: cropped ? "adjust" : "locked" };
}

export function LiveCameraMirror({ dresses, selectedId, onSelect, onExit }: { dresses: MirrorDress[]; selectedId: string; onSelect: (id: string) => void; onExit: () => void }) {
  const video = useRef<HTMLVideoElement>(null); const frame = useRef<number | null>(null); const model = useRef<PoseModel | null>(null);
  const [status, setStatus] = useState<ScannerState>("opening"); const [fit, setFit] = useState<GarmentFrame>({ left: 28, top: 25, width: 44, height: 56, confidence: "searching" });
  const selected = dresses.find(dress => dress.id === selectedId) ?? dresses[0];

  useEffect(() => {
    let stream: MediaStream | null = null; let stopped = false;
    async function boot() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1080 }, height: { ideal: 1440 } }, audio: false });
        if (stopped || !video.current) return; video.current.srcObject = stream; await video.current.play();
        const vision = await import("@mediapipe/tasks-vision"); const wasm = await vision.FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm");
        model.current = await vision.PoseLandmarker.createFromOptions(wasm, { baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task" }, runningMode: "VIDEO", numPoses: 1 });
        const scan = () => {
          const source = video.current; if (!source || stopped) return;
          const points = model.current?.detectForVideo(source, performance.now()).landmarks[0];
          const next = garmentFrame(points); setFit(next);
          setStatus(next.confidence === "locked" ? "framed" : next.confidence === "adjust" ? "reframe" : "scanning");
          frame.current = requestAnimationFrame(scan);
        };
        scan();
      } catch {
        setStatus("blocked");
      }
    }
    boot(); return () => { stopped = true; if (frame.current) cancelAnimationFrame(frame.current); model.current?.close?.(); stream?.getTracks().forEach(track => track.stop()); };
  }, []);

  const statusText = status === "blocked" ? "Allow camera access to start the mirror" : status === "framed" ? "Live fit locked" : status === "reframe" ? "Step back for a full-body view" : status === "opening" ? "Opening mirror" : "Scanning your silhouette";
  return <section className="mirror-stage"><div className="mirror-view"><video ref={video} playsInline muted aria-label="Live mirror camera preview"/><div className="mirror-grid"/>{selected?.image && <img className={`mirror-garment ${fit.confidence}`} src={selected.image} alt="" style={{ left: `${fit.left}%`, top: `${fit.top}%`, width: `${fit.width}%`, height: `${fit.height}%` }}/>}<span className={`mirror-status ${status}`}><ScanLine size={14}/>{statusText}</span><div className="mirror-privacy"><ShieldCheck size={14}/> Live mirror only. No photo is captured or uploaded.</div></div><aside className="mirror-panel"><button className="mirror-close" onClick={onExit}>Close</button><span className="kicker">AI clothes mirror</span><h1>Change outfits in real time.</h1><p>Pick a dress and stand in the guide. Drape scans your pose locally and places the boutique look over the live camera feed.</p><div className="mirror-picked"><b>{selected?.title ?? "Choose a dress"}</b><span>{selected?.note ?? "Live catalogue piece"}</span>{selected?.priceCents ? <small>${(selected.priceCents / 100).toFixed(0)}</small> : null}</div><div className="mirror-rail">{dresses.map(dress => <button key={dress.id} className={dress.id === selected?.id ? "selected" : ""} onClick={() => onSelect(dress.id)}>{dress.image ? <img src={dress.image} alt=""/> : <RotateCcw size={18}/>}<span>{dress.title}</span></button>)}</div></aside></section>;
}
