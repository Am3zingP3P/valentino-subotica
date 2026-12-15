/**
 * VERIFIED public facts about the salon (sources in docs/CONTRACT.md §Facts).
 * Do NOT add facts here that are not verified. Unknowns stay null.
 */
export const salon = {
  name: "Valentino",
  legalName: null as string | null, // registered partnership name to be confirmed via APR extract
  taxId: null as string | null, // PIB — to be confirmed by the owner
  registrationNumber: null as string | null, // MB — to be confirmed by the owner
  address: {
    street: "Trg Jakaba i Komora 2",
    postalCode: "24000",
    city: { hu: "Szabadka", sr: "Subotica", en: "Subotica" },
    country: { hu: "Szerbia", sr: "Srbija", en: "Serbia" },
    countryCode: "RS",
  },
  // Square names as used locally (HU name for the square is the same proper noun)
  geo: { lat: 46.1008289, lng: 19.6614105 },
  plusCode: "4M26+8H Subotica",
  phone: { display: "024 554 992", e164: "+38124554992" },
  email: null as string | null,
  website: null as string | null,
  googleMapsUrl:
    "https://www.google.com/maps/place/VALENTINO/@46.1008289,19.6614105,17z/data=!3m1!4b1!4m6!3m5!1s0x474366c663254c33:0x70ed98252c9a994!8m2!3d46.1008289!4d19.6614105!16s%2Fg%2F11_s1swl2",
  googleDirectionsUrl: "https://www.google.com/maps/dir/?api=1&destination=46.1008289,19.6614105",
  // "Write a review" deep link needs the Place ID from Google Business Profile — to be added by the owner.
  googleReviewUrl: null as string | null,
  /** Opening hours, ISO weekday 1=Mon … 7=Sun, local time Europe/Belgrade. Source: Google Maps, 15 Dec 2026. */
  openingHours: [
    { day: 1, open: "08:00", close: "19:00" },
    { day: 2, open: "08:00", close: "19:00" },
    { day: 3, open: "08:00", close: "19:00" },
    { day: 4, open: "08:00", close: "19:00" },
    { day: 5, open: "08:00", close: "19:00" },
    { day: 6, open: "08:00", close: "14:00" },
  ] as { day: number; open: string; close: string }[],
  /** Google rating snapshot. Live value replaces this when GOOGLE_PLACES_API_KEY is set. */
  rating: { value: 4.9, count: 57, source: "Google", asOf: "2026-12-15" },
  timeZone: "Europe/Belgrade",
  currency: "RSD",
  social: { instagram: null as string | null, facebook: null as string | null, tiktok: null as string | null },
  /** True until the owners confirm services, prices, team and photos. Drives the preview banner + "sample" labels. */
  sampleContent: true,
} as const;

export type Salon = typeof salon;
