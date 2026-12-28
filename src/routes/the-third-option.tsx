import { createFileRoute } from "@tanstack/react-router";
import { ThirdOptionGame } from "@/components/game/ThirdOptionGame";

export const Route = createFileRoute("/the-third-option")({
  head: () => ({
    meta: [
      { title: "THE THIRD OPTION — La tercera opción · Gennaro Montecino" },
      { name: "description", content: "Una experiencia 3D surrealista. Tres actos, tres anomalías y una tercera posibilidad." },
      { name: "theme-color", content: "#080713" },
      { property: "og:title", content: "THE THIRD OPTION — La tercera opción" },
      { property: "og:description", content: "Dos opciones nunca fueron suficientes." },
      { property: "og:type", content: "website" },
    ],
  }),
  component: () => (
    <div className="pt-16 md:pt-20">
      <ThirdOptionGame />
    </div>
  ),
});
