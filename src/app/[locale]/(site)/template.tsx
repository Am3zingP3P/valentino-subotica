import type { ReactNode } from "react";
import { PageTransition } from "@/components/site/PageTransition";

export default function SiteTemplate({ children }: { children: ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
