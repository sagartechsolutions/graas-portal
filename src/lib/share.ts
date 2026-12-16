import type { Metadata } from "next";

/** The picture and words that WhatsApp, LinkedIn and others show for a link to graas.org.in. */
export const SHARE_IMAGE = { url: "/brand/graas-share.jpg", width: 1200, height: 630, alt: "GRAAS, the Global Robotics And Automation Society: learn, build and get certified in robotics and automation" };
export const shareCard = (title: string, description: string): Metadata["openGraph"] => ({ type: "website", siteName: "GRAAS", title, description, images: [SHARE_IMAGE] });
