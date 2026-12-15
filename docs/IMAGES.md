# Image inventory (SITE agent)

All site photos are derived from the real salon photos supplied on 2026-12-15 (`assets/salon-originals/`).
No stock, no AI imagery. Pipeline: `python3 scripts/images/build_salon_images.py` (crop → per-image white balance →
shared grade: walls pulled to saffron, the neon back room softened to a deeper lime, filmic curve with espresso-tinted
blacks, light vignette, film grain). Never upscaled beyond 1.25×. Output: graded JPEG masters (q86, progressive) in
`public/images/salon/`; `next/image` serves AVIF/WebP at the right width. Dimensions + 10 px WebP blur placeholders are
generated into `src/components/site/salon-images.generated.ts`. Alt text in HU/SR/EN: `messages/*/site.json → images.<id>`.

**People:** nobody is named anywhere (not in alt text, captions or file names). The name badge visible on the white coat
in `team-thumbs-up-front-room.png` is blurred before cropping. **Publication consent must be confirmed with every person
shown before launch** (rows marked "consent to confirm"). The photo with children was never supplied and must not be added.

| File (`public/images/salon/`) | Size | Source (`assets/salon-originals/`) | Crop box (x0,y0,x1,y1) | Upscale | Placement | People |
|---|---|---|---|---|---|---|
| `people-under-arch.jpg` | 1388×1850 | team-group-under-arch.png | 150,0,1538,1850 | – | Home hero (inside the gilded mirror: CSS fallback + 3D texture), gallery | 4 adults, faces — **consent to confirm** |
| `people-under-arch-wide.jpg` | 1538×1153 | team-group-under-arch.png | 0,420,1538,1573 | – | Team page group photo ("the people of Valentino", no names) | 4 adults, faces — **consent to confirm** |
| `people-thumbs-up.jpg` | 1600×898 | team-thumbs-up-front-room.png | full frame (badge blurred) | – | Home "The people", women's page photos, gallery | 3 adults, faces (+ a client under the dryer, from behind) — **consent to confirm** |
| `people-selfie.jpg` | 720×960 | barber-selfie-with-client.png | full frame | – | Home gallery collage, men's page photos, About "atmosphere", gallery | 2 adults, faces — **consent to confirm** |
| `barber-in-the-room.jpg` | 1536×1960 | barber-standing-arch-boombox.png | 0,0,1536,1960 | – | Home department card (men), men's hero, gallery | 1 adult, face — **consent to confirm** |
| `regular-by-the-mirrors.jpg` | 640×990 | barber-client-mirrors-watermark.png | 0,0,640,990 (Samsung watermark cropped out) | – | Home gallery collage, gallery | 1 adult, face — **consent to confirm** |
| `hood-dryer.jpg` | 249×383 | team-thumbs-up-front-room.png | 262,150,470,470 | 1.2× | Women's hero (small arch), About "rooms", gallery | client under the dryer, from behind, not identifiable — consent to confirm |
| `arch-and-beam.jpg` | 678×540 | team-group-under-arch.png | 860,70,1538,610 | – | About hero, home gallery collage, gallery | none |
| `arch-and-beam-tall.jpg` | 560×580 | team-group-under-arch.png | 880,60,1440,640 | – | Home department card (women), women's hero | none |
| `yellow-wall-arch.jpg` | 600×600 | barber-standing-arch-boombox.png | 0,0,600,600 | – | Gallery | none |
| `gilded-mirror.jpg` | 496×710 | barber-standing-arch-boombox.png | 1040,400,1536,1110 | – | Home gallery collage, men's page photos, About "rooms", gallery | none |
| `mirror-and-sconce.jpg` | 420×576 | team-thumbs-up-front-room.png | 1250,80,1600,560 | 1.2× | Home "objects" (mirror), women's page photos, gallery | none |
| `boombox-shelf.jpg` | 290×250 | team-thumbs-up-front-room.png | 1030,140,1262,340 | 1.25× | Home "objects" (radio), men's page photos, About "regulars" (+3D boombox accent), gallery | none |
| `studded-chair.jpg` | 316×580 | barber-standing-arch-boombox.png | 1220,1240,1536,1820 | 1.2× | Home "objects" (chair), men's hero (small arch), gallery | none |
| `sink-and-tiles.jpg` | 532×312 | barber-standing-arch-boombox.png | 1110,1050,1536,1300 | 1.25× | Men's page photos, gallery | none |
| `wall-clock.jpg` | 276×264 | team-group-under-arch.png | 20,0,250,220 | 1.2× | Home "objects" (clock), About "the square", gallery | none |
| `waiting-chairs.jpg` | 330×808 | team-group-under-arch.png | 0,1240,330,2048 | – | Women's page photos, gallery | none |
| `green-room.jpg` | 372×336 | team-thumbs-up-front-room.png | 290,0,600,280 | 1.2× | Home gallery collage, women's page photos, gallery | none |

Notes
- The source files are low-resolution phone shots (largest 2048 px), so detail crops are shown small and framed
  (arches, double gilt hairlines) rather than full-bleed. A professional shoot (interiors, portraits with consent,
  finished cuts/colour) would let the gallery and team pages grow; the components already accept any image.
- `public/textures/*` belongs to the 3D agent. The hero's 3D mirror receives `people-under-arch.jpg` as its photo.
- To swap a photo: edit/extend `SPECS` in the script, re-run it, add alt text for the new id in all three `site.json`.
