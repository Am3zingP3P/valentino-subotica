import type { ReactNode } from "react";

/**
 * Page wrapper kept for API stability. The page-to-page transition is the ink curtain
 * (`@/components/motion/PageCurtain`, mounted once in the locale layout): it covers the screen, swaps the
 * route underneath and lifts while the new hero rises. A React <ViewTransition> here would snapshot the
 * page above the curtain, so none is used.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
