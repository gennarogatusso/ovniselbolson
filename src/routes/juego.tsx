import { createFileRoute } from "@tanstack/react-router";
import { UfoGame } from "@/components/game/UfoGame";

export const Route = createFileRoute("/juego")({
  head: () => ({
    meta: [
      { title: "OVNIS EN EL BOLSÓN — Videojuego · Gennaro Montecino" },
      { name: "description", content: "Un OVNI aparece sobre El Bolsón y se lleva a tu gato. Juego 2D gratuito en la página de Gennaro Montecino." },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "OVNIS: EL BOLSÓN" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "theme-color", content: "#171d2c" },
      { property: "og:title", content: "OVNIS EN EL BOLSÓN — Videojuego · Gennaro Montecino" },
      { property: "og:description", content: "Perseguí al platillo volador y recuperá a tu gato en la Comarca Andina." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "manifest", href: "/manifest-ovnis.webmanifest" },
      { rel: "apple-touch-icon", href: "/imagens/logo%20gennaro.png.png" },
    ],
  }),
  component: () => (
    <div className="h-[100svh] w-full pt-16 md:pt-20">
      <UfoGame />
    </div>
  ),
});
