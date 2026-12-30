import type { Metadata } from "next";
import "@fontsource/ibm-plex-sans-thai/400.css";
import "@fontsource/ibm-plex-sans-thai/600.css";
import "@fontsource/ibm-plex-sans-thai/700.css";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import { Inter } from "next/font/google";
import Script from "next/script";
import { cn } from "@/lib/utils";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
// production only, so local and preview runs do not show up in the stats
const gtmId = process.env.VERCEL_ENV === "production" ? "GTM-KSGDP6BP" : null;

export const metadata: Metadata = {
  title: "GPX Flyover",
  description: "เปลี่ยนเส้นทางเดินป่า (GPX, FIT) เป็นวิดีโอ 3D แนวตั้งสำหรับ Story",
  openGraph: { type: "website", siteName: "GPX Flyover", locale: "th_TH" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="th" className={cn("font-sans antialiased", inter.variable)}>
      <body className="min-h-screen">
        {children}
        {gtmId && (
          <Script id="gtm">
            {`window.dataLayer=window.dataLayer||[];window.dataLayer.push({"gtm.start":Date.now(),event:"gtm.js"});
var s=document.createElement("script");s.async=true;s.src="https://www.googletagmanager.com/gtm.js?id=${gtmId}";document.head.appendChild(s);`}
          </Script>
        )}
      </body>
    </html>
  );
}
