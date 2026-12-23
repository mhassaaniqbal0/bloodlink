import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AuthProvider } from "@/lib/auth";
import { DemoBanner } from "@/components/demo";
import { Header } from "@/components/header";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "BloodLink — find eligible blood donors nearby",
  description: "BloodLink matches urgent blood requests with nearby, eligible donors in Islamabad and Rawalpindi.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-stone-50 text-stone-900">
        <AuthProvider>
          <Header />
          <DemoBanner />
          <main className="flex-1">{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
