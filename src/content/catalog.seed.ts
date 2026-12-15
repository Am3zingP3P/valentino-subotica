/**
 * SAMPLE catalog used until Valentino confirms its real services, prices and team.
 * Every record has isSample: true. Prices are illustrative only and are always shown with a
 * "sample" label while salon.sampleContent is true. Replace via the admin (database) or by
 * editing this file — never present these as real offers.
 */
import type { Catalog, Department, Service, ServiceCategory, StaffMember, WorkingHours } from "@/lib/types";

export const departments: Department[] = [
  {
    id: "men",
    name: { hu: "Férfi fodrászat", sr: "Muški frizer", en: "Men's barbering" },
    tagline: {
      hu: "Hajvágás, szakáll és ápolás",
      sr: "Šišanje, brada i nega",
      en: "Cuts, beards and grooming",
    },
  },
  {
    id: "women",
    name: { hu: "Női fodrászat", sr: "Ženski salon", en: "Women's salon" },
    tagline: {
      hu: "Vágás, festés és frizurák",
      sr: "Šišanje, farbanje i frizure",
      en: "Cuts, colour and styling",
    },
  },
];

export const categories: ServiceCategory[] = [
  { id: "men-cuts", department: "men", sort: 1, name: { hu: "Hajvágás", sr: "Šišanje", en: "Cuts" } },
  { id: "men-beard", department: "men", sort: 2, name: { hu: "Szakáll", sr: "Brada", en: "Beard" } },
  { id: "women-cuts", department: "women", sort: 1, name: { hu: "Vágás és beszárítás", sr: "Šišanje i feniranje", en: "Cut and blow-dry" } },
  { id: "women-colour", department: "women", sort: 2, name: { hu: "Festés", sr: "Farbanje", en: "Colour" } },
  { id: "women-styling", department: "women", sort: 3, name: { hu: "Frizurák és hajápolás", sr: "Frizure i nega kose", en: "Styling and care" } },
];

const s = (x: Omit<Service, "active" | "isSample" | "bufferMin"> & { bufferMin?: number }): Service => ({
  bufferMin: 5,
  active: true,
  isSample: true,
  ...x,
});

export const services: Service[] = [
  // Men
  s({ id: "men-haircut", department: "men", categoryId: "men-cuts", sort: 1, durationMin: 30, priceRsd: 1200, priceFrom: false, requiresConsultation: false, combinable: true,
    name: { hu: "Férfi hajvágás", sr: "Muško šišanje", en: "Men's haircut" },
    description: { hu: "Rövid egyeztetés, vágás ollóval és géppel, a végén formázás.", sr: "Kratak dogovor, šišanje makazama i mašinicom i završno sređivanje.", en: "A quick consultation, a scissor and clipper cut, finished with styling." } }),
  s({ id: "men-fade", department: "men", categoryId: "men-cuts", sort: 2, durationMin: 40, priceRsd: 1400, priceFrom: false, requiresConsultation: false, combinable: true,
    name: { hu: "Fade hajvágás", sr: "Fade šišanje", en: "Fade haircut" },
    description: { hu: "Géppel vágott, kézzel finoman eldolgozott átmenet, éles kontúrral.", sr: "Postepeni prelaz mašinicom, ručno doteran, sa oštrom konturom.", en: "A hand-blended fade with a sharp line-up." } }),
  s({ id: "men-buzz", department: "men", categoryId: "men-cuts", sort: 3, durationMin: 20, priceRsd: 800, priceFrom: false, requiresConsultation: false, combinable: true,
    name: { hu: "Gépi hajvágás", sr: "Šišanje mašinicom", en: "Clipper cut" },
    description: { hu: "Egyhosszúságú vágás géppel.", sr: "Šišanje mašinicom na jednu dužinu.", en: "A one-length clipper cut." } }),
  s({ id: "men-beard", department: "men", categoryId: "men-beard", sort: 4, durationMin: 20, priceRsd: 800, priceFrom: false, requiresConsultation: false, combinable: true,
    name: { hu: "Szakálligazítás", sr: "Sređivanje brade", en: "Beard trim" },
    description: { hu: "A szakáll formázása és a kontúr kialakítása.", sr: "Oblikovanje brade i oštra kontura.", en: "Beard shaping with a clean line-up." } }),
  s({ id: "men-cut-beard", department: "men", categoryId: "men-beard", sort: 5, durationMin: 50, priceRsd: 1800, priceFrom: false, requiresConsultation: false, combinable: false,
    name: { hu: "Hajvágás és szakálligazítás", sr: "Šišanje i sređivanje brade", en: "Haircut and beard trim" },
    description: { hu: "A teljes felfrissülés: hajvágás és szakállformázás egy alkalommal.", sr: "Kompletno sređivanje: šišanje i oblikovanje brade u jednom terminu.", en: "The full refresh: a haircut and beard shaping in one visit." } }),
  // Women
  s({ id: "women-cut-blowdry", department: "women", categoryId: "women-cuts", sort: 1, durationMin: 60, priceRsd: 2500, priceFrom: true, requiresConsultation: false, combinable: true,
    name: { hu: "Női hajvágás és beszárítás", sr: "Žensko šišanje i feniranje", en: "Women's cut and blow-dry" },
    description: { hu: "Mosás, vágás és beszárítás. Az ár a haj hosszától függ.", sr: "Pranje, šišanje i feniranje. Cena zavisi od dužine kose.", en: "Wash, cut and blow-dry. Price depends on hair length." } }),
  s({ id: "women-blowdry", department: "women", categoryId: "women-cuts", sort: 2, durationMin: 45, priceRsd: 1500, priceFrom: true, requiresConsultation: false, combinable: true,
    name: { hu: "Mosás és beszárítás", sr: "Pranje i feniranje", en: "Wash and blow-dry" },
    description: { hu: "Egyenesre vagy hullámosra szárítva.", sr: "Feniranje na ravno ili u talase.", en: "A sleek or wavy blow-dry." } }),
  s({ id: "women-roots", department: "women", categoryId: "women-colour", sort: 3, durationMin: 90, priceRsd: 3500, priceFrom: true, requiresConsultation: false, combinable: true,
    name: { hu: "Tőfestés", sr: "Farbanje izrasta", en: "Root colour" },
    description: { hu: "A lenőtt hajtő festése, beszárítással.", sr: "Farbanje izraslog dela kose, sa feniranjem.", en: "A root touch-up, finished with a blow-dry." } }),
  s({ id: "women-highlights", department: "women", categoryId: "women-colour", sort: 4, durationMin: 150, priceRsd: 6500, priceFrom: true, requiresConsultation: false, combinable: false,
    name: { hu: "Melír / balayage", sr: "Pramenovi / balayage", en: "Highlights / balayage" },
    description: { hu: "Természetes, fénylő átmenetek. Az időtartam és az ár a hajtól függ.", sr: "Prirodni prelazi koji hvataju svetlo. Trajanje i cena zavise od kose.", en: "Natural, light-catching blends. Time and price depend on your hair." } }),
  s({ id: "women-colour-correction", department: "women", categoryId: "women-colour", sort: 5, durationMin: 180, priceRsd: null, priceFrom: false, requiresConsultation: true, combinable: false,
    name: { hu: "Színkorrekció", sr: "Korekcija boje", en: "Colour correction" },
    description: { hu: "Előzetes konzultáció szükséges.", sr: "Potrebna je prethodna konsultacija.", en: "Consultation required first." } }),
  s({ id: "women-treatment", department: "women", categoryId: "women-styling", sort: 6, durationMin: 30, priceRsd: 1500, priceFrom: true, requiresConsultation: false, combinable: true,
    name: { hu: "Hajápoló kezelés", sr: "Tretman za kosu", en: "Hair treatment" },
    description: { hu: "Regeneráló kezelés, a haj állapotához igazítva.", sr: "Regenerišući tretman prilagođen stanju kose.", en: "Restorative treatment tailored to your hair." } }),
  s({ id: "women-updo", department: "women", categoryId: "women-styling", sort: 7, durationMin: 60, priceRsd: 3000, priceFrom: true, requiresConsultation: false, combinable: false,
    name: { hu: "Alkalmi frizura", sr: "Svečana frizura", en: "Occasion styling" },
    description: { hu: "Esküvőre, ballagásra, bálra és ünnepi alkalmakra.", sr: "Za venčanja, mature i proslave.", en: "For weddings, graduations and celebrations." } }),
];

const sampleBio = {
  hu: "Mintaprofil. A valódi bemutatkozás a fotózás után kerül ide.",
  sr: "Primer profila. Pravo predstavljanje biće dodato posle fotografisanja.",
  en: "Sample profile. The real introduction will be added after the photo shoot.",
};

export const staff: StaffMember[] = [
  { id: "sample-barber-1", slug: "barber-1", sort: 1, department: "men", active: true, isSample: true, photo: null, bio: sampleBio,
    displayName: { hu: "Borbély 1", sr: "Berber 1", en: "Barber 1" },
    role: { hu: "Borbély (minta)", sr: "Berber (primer)", en: "Barber (sample)" },
    serviceIds: ["men-haircut", "men-fade", "men-buzz", "men-beard", "men-cut-beard"] },
  { id: "sample-barber-2", slug: "barber-2", sort: 2, department: "men", active: true, isSample: true, photo: null, bio: sampleBio,
    displayName: { hu: "Borbély 2", sr: "Berber 2", en: "Barber 2" },
    role: { hu: "Borbély (minta)", sr: "Berber (primer)", en: "Barber (sample)" },
    serviceIds: ["men-haircut", "men-fade", "men-buzz", "men-beard", "men-cut-beard"] },
  { id: "sample-stylist-1", slug: "stylist-1", sort: 3, department: "women", active: true, isSample: true, photo: null, bio: sampleBio,
    displayName: { hu: "Fodrász 1", sr: "Frizer 1", en: "Stylist 1" },
    role: { hu: "Fodrász (minta)", sr: "Frizer (primer)", en: "Stylist (sample)" },
    serviceIds: ["women-cut-blowdry", "women-blowdry", "women-roots", "women-highlights", "women-treatment", "women-updo"] },
  { id: "sample-stylist-2", slug: "stylist-2", sort: 4, department: "women", active: true, isSample: true, photo: null, bio: sampleBio,
    displayName: { hu: "Fodrász 2", sr: "Frizer 2", en: "Stylist 2" },
    role: { hu: "Színspecialista (minta)", sr: "Kolorista (primer)", en: "Colourist (sample)" },
    serviceIds: ["women-cut-blowdry", "women-blowdry", "women-roots", "women-highlights", "women-treatment"] },
];

/** Sample weekly hours: everyone works the salon's verified opening hours, with a 30-minute break on weekdays. */
export const workingHours: WorkingHours[] = staff.flatMap((m) => [
  ...[1, 2, 3, 4, 5].map((day) => ({ staffId: m.id, day, start: "08:00", end: "19:00", breaks: [{ start: "13:00", end: "13:30" }] })),
  { staffId: m.id, day: 6, start: "08:00", end: "14:00", breaks: [] },
]);

export const seedCatalog: Catalog = { departments, categories, services, staff, source: "seed" };
