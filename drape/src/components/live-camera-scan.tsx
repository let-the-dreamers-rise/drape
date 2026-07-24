"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, LoaderCircle, ScanLine, ShieldCheck } from "lucide-react";

type ScannerState = "opening" | "scanning" | "framed" | "reframe" | "blocked";
type Landmark = { x: number; y: number; visibility?: number };
type PoseModel = { detectForVideo: (source: HTMLVideoElement, timestamp: number) => { landmarks: Landmark[][] }; close?: () => void };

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
