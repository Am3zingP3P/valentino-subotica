// TEMPORARY 3D test route (3D agent). Deleted before hand-off.
import type { ReactNode } from "react";
export const metadata = { robots: { index: false, follow: false } };
export default function TestLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#faf5ea" }}>{children}</body>
    </html>
  );
}
