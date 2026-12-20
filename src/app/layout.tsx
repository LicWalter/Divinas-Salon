import "@fontsource-variable/dm-sans";
import "@fontsource-variable/cormorant-garamond";
import "@fontsource-variable/cormorant-garamond/wght-italic.css";
import "./globals.css";
export const metadata = {
  title: "Divinas Salon · Valle del Lili, Cali",
  description:
    "Explora los servicios de belleza y organiza tu visita. Propuesta local de SalonYa.",
  robots: { index: false, follow: false },
};
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CO" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
