import { MobileTryOn } from "@/components/mobile-try-on";

export default async function TryOnPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <MobileTryOn token={token}/>;
}
