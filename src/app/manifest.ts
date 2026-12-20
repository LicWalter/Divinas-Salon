import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SalonYa · Agenda del salón",
    short_name: "SalonYa",
    start_url: "/agenda",
    display: "standalone",
    lang: "es-CO",
    theme_color: "#80354d",
    background_color: "#fffafa",
    icons: [192, 512].map((n) => ({
      src: "/salonya-" + n + ".png",
      sizes: n + "x" + n,
      type: "image/png",
    })),
  };
}
