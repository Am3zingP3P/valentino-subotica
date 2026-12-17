// TEMPORARY dev-only lab for FX3D (deleted before handoff).
import { ArchPassage } from "@/components/home/ArchPassage";
import { FluidInk } from "@/components/fx/FluidInk";

export default function Lab() {
  return (
    <main style={{ fontFamily: "Onest Variable, system-ui" }}>
      <div style={{ height: "100vh", display: "grid", placeItems: "center" }}>
        <p>top spacer</p>
      </div>
      <ArchPassage
        id="arch"
        tag="03 · A boltív"
        beats={[
          { kicker: "Első terem · Férfiak", title: "Elöl a borbélyszék.", body: "Gyors, pontos férfi hajvágás és szakállformázás az első teremben." },
          { kicker: "A boltív", title: "Egy boltív köti össze a két termet.", body: "A szalon szíve: átlépsz rajta, és megváltozik a fény." },
          { kicker: "Hátsó terem · Nők", title: "Hátul a női szalon.", body: "Festés, vágás, styling — nyugodtabb tempóban, a hátsó teremben. ő ű č ć š ž đ" },
        ]}
        fallbackImage={{ src: "/images/salon/arch-and-beam-mono.jpg", alt: "A boltív a két terem között" }}
      />
      <section id="fluid" style={{ position: "relative", height: "100vh", display: "grid", placeItems: "center", overflow: "hidden" }}>
        <FluidInk />
        <h2 style={{ position: "relative", fontSize: "4.5rem", fontWeight: 600, letterSpacing: "-0.03em", margin: 0 }}>Foglalj időpontot.</h2>
      </section>
    </main>
  );
}
