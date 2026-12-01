import { createFileRoute } from "@tanstack/react-router";
import { Route40LowPolyOpening } from "@/components/game/Route40LowPolyOpening";

export const Route = createFileRoute("/la-senal-ruta-40")({
  head: () => ({
    meta: [
      { title: "PATAGONIA UNKNOWN — Demo de terror y misterio · Gennaro Montecino" },
      { name: "description", content: "PATAGONIA UNKNOWN es una demo de terror y misterio en un entorno 3D ambientado en la Patagonia argentina." },
      { property: "og:title", content: "PATAGONIA UNKNOWN — Demo de terror y misterio" },
      { property: "og:description", content: "Explorá un paisaje patagónico aislado y descubrí los secretos que esconde el bosque." },
      { name: "twitter:title", content: "PATAGONIA UNKNOWN — Demo" },
      { name: "twitter:description", content: "Una experiencia 3D de terror y misterio ambientada en la Patagonia argentina." },
      { property: "og:type", content: "website" },
    ],
  }),
  component: Route40LowPolyOpening,
});
