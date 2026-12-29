import type { Metadata } from "next";
import "@fontsource/ibm-plex-sans-thai/400.css";
import "@fontsource/ibm-plex-sans-thai/600.css";
import "@fontsource/ibm-plex-sans-thai/700.css";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import { Inter } from "next/font/google";
import { cn } from "@/lib/utils";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "GPX Flyover",
  description: "เปลี่ยนเส้นทางเดินป่า (GPX, FIT) เป็นวิดีโอ 3D แนวตั้งสำหรับ Story",
  openGraph: { type: "website", siteName: "GPX Flyover", locale: "th_TH" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={cn("dark font-sans antialiased", inter.variable)}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
