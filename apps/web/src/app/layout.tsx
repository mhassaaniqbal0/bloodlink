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

const title = "BloodLink — find eligible blood donors nearby";
const description =
  "BloodLink matches urgent blood requests with nearby, eligible donors in Islamabad and Rawalpindi.";

// Link previews need full addresses. Vercel provides the live one at build time.
const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(productionHost ? `https://${productionHost}` : "http://localhost:3000"),
  title,
  description,
  openGraph: { title, description, siteName: "BloodLink", type: "website", locale: "en_US", url: "/" },
  twitter: { card: "summary_large_image", title, description },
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
