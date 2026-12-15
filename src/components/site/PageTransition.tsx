import { ViewTransition, type ReactNode } from "react";

/**
 * Page-to-page cross-fade with a small rise (styles in motion.css → ::view-transition-*(.page)).
 * Browsers without the View Transitions API simply swap pages; reduced motion disables it.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page" exit="page" default="none">
      {children}
    </ViewTransition>
  );
}
