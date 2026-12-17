// TEMPORARY dev-only lab for FX3D (deleted before handoff).
import "@fontsource-variable/onest";
import "@fontsource-variable/jetbrains-mono";
import type { ReactNode } from "react";

export default function LabLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="hu">
      <body style={{ margin: 0, background: "#0c0b0a", color: "#efe9e1" }}>{children}</body>
    </html>
  );
}
