import type { Metadata } from "next";
import { shareCard } from "@/lib/share";
import StudioApp from "./StudioApp";

export const metadata: Metadata = { title: "Expert studio", robots: { index: false }, openGraph: shareCard("Teach on GRAAS", "Host live sessions and workshops on robotics and automation. GRAAS looks after registration, payments and certificates.") };

export default function Page() {
  return <StudioApp />;
}
