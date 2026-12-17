import type { Metadata, Viewport } from "next";
import "./globals.css";
import Snow from "@/components/Snow";
import { Mountains_of_Christmas } from "next/font/google";

const festive = Mountains_of_Christmas({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-festive" });

export const metadata: Metadata = {
  title: "Fiesta de Navidad ren®",
  description: "Juegos en vivo para la fiesta de Navidad de ren®",
  icons: { icon: "/logo.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#0B1120",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={festive.variable}>
      <body className="min-h-[100dvh] font-sans antialiased">
        <Snow />
        <div className="relative z-10">{children}</div>
      </body>
    </html>
  );
}
