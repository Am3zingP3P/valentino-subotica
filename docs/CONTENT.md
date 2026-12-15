# Content guide — tone of voice, glossary, local-SEO keyword map

Owner: CONTENT/SEO agent. Applies to every user-facing string in `messages/*/*.json`, the catalog
(`src/content/catalog.seed.ts`, later the admin/database) and emails. Hungarian first, then Serbian, then English.
Census 2022: Subotica is roughly 34 % Serb and 26 % Hungarian, so HU and SR get equal care; neither is a translation of the other.

## 1. Voice in one sentence
**The salon on the square: warm, unhurried, plain-spoken and exact.** We sound like a good neighbourhood salon that has been
there for decades — friendly, never cute, never salesy — and like a business that tells you exactly what happens next.

Always
- Say concrete things: the room, the arch, the chairs, the time it takes, what changes the price.
- Short sentences. One idea per sentence. Verbs over nouns ("Foglaljon" not "Foglalás lebonyolítása").
- Tell the truth about what is not known yet ("sample", "to be confirmed", "consultation first").
- Use the facts in `src/content/salon.ts` and docs/RESEARCH.md only. Never a founding year, staff names, awards, review quotes or prices that the salon has not confirmed.

Never
- Superlatives we cannot prove ("the best barber in Subotica", "the most experienced"), urgency tricks, exclamation-mark selling.
- "Luxury", "exclusive", "premium" in copy (the craft shows it; the words cheapen it).
- Machine-translated calques (SR "stilizovanje" for styling, HU "styling" in running text, EN "hairdressing saloon").
- Partner names from the registered name (not published until the owner agrees).

## 2. Language specifics

### Hungarian (default) — written as a Szabadka native would
- **Form of address: magázás** (polite "Ön"), mostly implied by the verb: *Foglaljon*, *Válasszon*, *Hívjon minket*. Write "Ön" only where the sentence needs it.
  CTAs may be first person: *Időpontot foglalok*, *Kiválasztom*.
- Local names: **Szabadka**, **a Jakab és Komor tér** (*a Jakab és Komor téren*), postal address stays official: *Trg Jakaba i Komora 2, 24000 Szabadka*.
- Serbian law references the Vojvodina way: *a Törvény 12. szakasza (1) bekezdésének 2. pontja*; gazette: *az SZK Hivatalos Közlönye, 87/2018. szám*.
- Vowel harmony with brand/foreign words: **a Valentinóba / a Valentinóban** (o → ó), **a Google-on** (gugli → back vowel, *not* "Google-ön"), **RSD-től** (er-es-dé → front vowel).
  Prices: "{price}-től" works because the formatted price ends in "RSD".
- Typography: quotes „…”, en dash with spaces ( – ) not em dash, decimal comma (4,9), times "8–19" or "8:00", thin/normal space as thousands separator (2 500).
- Hyphenated compounds per AkH: *e-mail-cím*, *Google-értékelés*, *marketing-jelölőnégyzet*.

### Serbian — natural Serbian Latin as used in Vojvodina
- **Form of address: "vi"** (lowercase), imperative plural in body copy: *Zakažite*, *Izaberite*, *Pozovite nas*. Buttons may use the short imperative: *Zakaži*, *Dalje*, *Izaberi*.
- Ekavian forms (*vreme, mesto, cena, uslovi*), Latin script only. Cyrillic is out of scope for v1 (see SEO.md).
- Local names: **Subotica**, **Trg Jakaba i Komora** (*na Trgu Jakaba i Komora*).
- Plurals matter: use ICU `plural` with `one / few / other` for counts (*1 sat, 2 sata, 12 sati; 24 meseca*). Never write "24 meseci".
- Brand: "salon Valentino" in formal text; colloquial declension "u Valentinu" is fine in marketing copy.
- Law references: *član 12. stav 1. tačka 2) Zakona*; gazette „Službeni glasnik RS“, br. 87/2018.
- Typography: quotes „…“ (closing “, not ”), en dash with spaces, decimal comma, "08–19". Spelling: **e-mail** (site-wide choice; consistent with the booking UI).

### English — professional, British spelling
- *colour, centre, programme*, dates "15 December 2026", 24-hour times "08:00–19:00".
- Local names: **Subotica**, **Jakab and Komor Square** (official tourist-board spelling) in running text; postal address *Trg Jakaba i Komora 2, 24000 Subotica*.
- Sentence-case headings and titles ("Book online", not "Book Online"). Typographic apostrophe ’ in long copy.

## 3. Glossary of service terms

| Concept | HU | SR | EN | Notes |
|---|---|---|---|---|
| Men's department | Férfi fodrászat | Muški frizer (dept.), muško odeljenje | Men's barbering | "borbély" = the barber (person) |
| Women's department | Női fodrászat | Ženski salon, žensko odeljenje | Women's salon | |
| Department (generic) | részleg | odeljenje | department | SR booking step should say *Odeljenje*, not *Salon* |
| Barber | borbély | berber | barber | |
| Hairdresser / stylist | fodrász | frizer (f. frizerka only when the person is known) | stylist / hairdresser | generic masculine in SR |
| Haircut | hajvágás | šišanje | haircut, cut | |
| Clipper cut | gépi hajvágás | šišanje mašinicom | clipper cut | not "géppel vágás" |
| Fade | fade (átmenetes vágás) | fade (postepeni prelaz) | fade | HU/SR barbers use "fade"; avoid SR "blendovan" |
| Line-up / edge | kontúr | kontura | line-up | |
| Beard trim | szakálligazítás | sređivanje brade | beard trim | "szakállformázás" = beard shaping |
| Blow-dry | beszárítás (szárítás) | feniranje | blow-dry | HU salon term is *beszárítás* |
| Wash | mosás | pranje | wash | |
| Root colour | tőfestés | farbanje izrasta / izraslog dela | root colour, root touch-up | not "izrasla" |
| Highlights | melír | pramenovi | highlights | |
| Balayage | balayage | balayage | balayage | |
| Full colour | festés | farbanje | colour | |
| Colour correction | színkorrekció | korekcija boje | colour correction | consultation first |
| Treatment | hajápoló kezelés | tretman za kosu | hair treatment | |
| Occasion / updo | alkalmi frizura | svečana frizura | occasion styling | HU occasions: esküvő, ballagás, bál |
| Hood dryer | búrás szárító | hauba (za sušenje kose) | hood dryer | |
| Consultation first | konzultációval kezdődik | prvo konsultacija | consultation first | not bookable online |
| "from" price | …-tól/-től (RSD-től) | od … | from … | |
| Guide price | irányár | okvirna cena | guide price | |
| Appointment | időpont | termin | appointment | |
| Booking | foglalás | zakazivanje / rezervacija | booking | SR verb *zakazati* |
| First available | az első szabad (fodrász) | prvi slobodan (frizer) | first available | |
| Cancel / reschedule | lemondás / áthelyezés, módosítás | otkazivanje / pomeranje termina | cancel / reschedule | |
| Sample (preview data) | minta, mintaadat | primer | sample | |
| To be confirmed | megerősítésre vár | čeka potvrdu | to be confirmed | |
| Controller (GDPR-style) | adatkezelő | rukovalac | controller | ZZPL terms |
| Processor | adatfeldolgozó | obrađivač | processor | |
| Consent | hozzájárulás | pristanak (legal), saglasnost (UI) | consent | |

Studded black barber chair: HU *fekete, szegecselt borbélyszék*, SR *crna berberska stolica sa nitnama*, EN *black studded barber chair*.
Saffron walls: HU *sáfránysárga*, SR *boje šafrana*, EN *saffron*. Vaulted arch: HU *boltív*, SR *zasvođeni luk*, EN *vaulted arch*.

## 4. Usable location facts (sourced in docs/RESEARCH.md)
- The square **bears the names of the architects Dezső Jakab and Marcell Komor** (do not say "was named in …").
- The synagogue on the same square was **completed in 1902** and **reopened after restoration in 2018**; Jakab and Komor also designed the City Hall.
- The square has the **dairy market (Mlečna pijaca)** and a small park with a fountain.
- Do not mention UNESCO, heritage designation years, or Komor's death in marketing copy.

## 5. Local-SEO keyword map (targets, not measured data)

No keyword-volume data was available (see RESEARCH.md #28). These are **hypotheses to validate** with the
Google Business Profile *Performance → Searches* panel and Search Console queries after launch. One primary
phrase per page and language; never stuff, never create near-duplicate city pages.

| Page | HU (primary · secondary) | SR (primary · secondary) | EN (primary · secondary) |
|---|---|---|---|
| Home `/` | fodrászat Szabadka · fodrász Szabadka, Fodrászat Szabadkán | frizerski salon Subotica · frizer Subotica, frizerski saloni Subotica | hair salon Subotica · hairdresser Subotica |
| Men `/men` | férfi fodrász Szabadka · borbély Szabadka, barber Szabadka, férfi hajvágás | muški frizer Subotica · berber Subotica, berbernica Subotica, muško šišanje | barber Subotica · men's haircut Subotica, barbershop Subotica |
| Women `/women` | női fodrász Szabadka · női fodrászat Szabadka, melír, festés | ženski frizer Subotica · ženski frizerski salon, farbanje kose, pramenovi | women's hair salon Subotica · hairdresser Subotica |
| Services `/services` | fodrász árak Szabadka · hajvágás ár | cene frizera Subotica · cena šišanja | hair salon prices Subotica |
| Book `/book` | időpontfoglalás fodrász Szabadka · online foglalás | zakazivanje frizer Subotica · online zakazivanje | book a haircut Subotica |
| Contact `/contact` | Valentino fodrászat Szabadka · nyitvatartás, Jakab és Komor tér | Valentino Subotica · radno vreme, Trg Jakaba i Komora | Valentino Subotica · opening hours |
| About, Team, Gallery | brand + "Szabadka" | brand + "Subotica" | brand + "Subotica" |

Where they live: titles/descriptions in `messages/*/seo.json` (`pages.*`), H1s and intro copy in `site.json`
(SITE agent). The men's pages carry barber terms because the Google primary category is "Hair salon".
Re-check all meta descriptions when the real service list is confirmed (they mention beard care, which is plausible
for a barber but still unconfirmed).
