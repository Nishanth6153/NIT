import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Malar Foods | Factory Operations",
  description: "Order-to-audit operations for a packaged foods manufacturer.",
  applicationName: "Malar Foods Operations",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Malar Foods" },
};
export const viewport: Viewport = { themeColor: "#173d32", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
