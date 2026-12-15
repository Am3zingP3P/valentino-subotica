import type { MetadataRoute } from "next";

/**
 * Web app manifest. One file serves all languages, so the name is the brand ("Valentino", identical in
 * HU/SR/EN) and the description lists the departments in Hungarian (default) with Serbian and English.
 * Colours come from src/styles/tokens.css: espresso #2A211C (theme), saffron #E0A526 (splash background).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Valentino",
    short_name: "Valentino",
    description:
      "Valentino – fodrászat és borbély Szabadkán · frizerski salon i berbernica u Subotici · hair salon and barber in Subotica",
    lang: "hu",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#E0A526",
    theme_color: "#2A211C",
    categories: ["lifestyle", "beauty"],
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
