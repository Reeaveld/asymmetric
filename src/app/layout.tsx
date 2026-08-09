import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Geist_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "ISSI Asymmetric Bet Analyzer — 4-Pillar Stock Analysis",
  description:
    "Platform analisis saham syariah Indonesia (ISSI) 4-Pillar " +
    "(Fundamental, Teknikal, Bandarmologi, Narasi Intelligence) untuk " +
    "mengidentifikasi peluang Asymmetric Bet dengan Risk:Reward ≥ 1:3.",
  keywords: [
    "ISSI", "saham syariah", "asymmetric bet", "narrative intelligence",
    "IDX", "analisis saham", "investasi syariah",
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${inter.variable} ${geistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
