import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Teddy Capital — Autonomous Canine Trading System",
  description: "Real-time algorithmic trading powered by biosensor collar data from Teddy, a 4-year-old Wheaten Terrier.",
  icons: { icon: "/favicon.ico" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen" style={{ background: "#0a0a0f" }}>
        {children}
      </body>
    </html>
  );
}
