import type { Metadata, Viewport } from "next";

import { storeName } from "../lib/store-config";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: storeName,
    template: `%s | ${storeName}`,
  },
  description: "Online store for Bangladesh.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#2563eb",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
