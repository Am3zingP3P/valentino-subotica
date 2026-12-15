import type { ReactNode } from "react";
import "./globals.css";

// The <html> element is rendered by app/[locale]/layout.tsx (public site) and app/admin/layout.tsx (staff).
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
