import { salonImageData } from "./salon-images.generated";

export type SalonImageId = keyof typeof salonImageData;

export interface SalonImage {
  id: SalonImageId;
  src: string;
  width: number;
  height: number;
  category: "salon" | "people";
  people: boolean;
  blurDataURL: string;
}

/** Graded, art-directed crops of the real salon photos (see docs/IMAGES.md). Alt text: site.json → images.<id>. */
export function salonImage(id: SalonImageId): SalonImage {
  return salonImageData[id] as SalonImage;
}

/** Order used by the gallery page (duplicates/variant crops left out). */
export const galleryOrder: SalonImageId[] = [
  "people-under-arch",
  "arch-and-beam",
  "boombox-shelf",
  "people-selfie",
  "gilded-mirror",
  "wall-clock",
  "barber-in-the-room",
  "studded-chair",
  "green-room",
  "people-thumbs-up",
  "mirror-and-sconce",
  "hood-dryer",
  "regular-by-the-mirrors",
  "sink-and-tiles",
  "waiting-chairs",
  "yellow-wall-arch",
];
