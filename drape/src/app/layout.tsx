import type { Metadata } from "next";
import "./globals.css";
import "./customer-dressing-room.css";
import "./customer-live-camera.css";
import { PwaRegister } from "@/components/pwa-register";

export const metadata: Metadata = {
  title: "Drape — AI storefronts for boutiques",
  description: "AI-operated virtual try-on storefronts for independent fashion boutiques.",
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><PwaRegister />{children}</body></html>;
}
