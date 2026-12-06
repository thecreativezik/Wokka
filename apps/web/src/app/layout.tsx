import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import { AppToaster } from "@/components/toaster";
import "./globals.css";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Wokka", template: "%s · Wokka" },
  description:
    "Book vetted cleaners and laundry for your business in Accra, with fixed prices and live progress.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  // The page is light-only; this matches the header so the browser chrome blends in.
  themeColor: "#f4f5f9",
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GH" className={manrope.variable}>
      <body>
        {children}
        <AppToaster />
      </body>
    </html>
  );
}
