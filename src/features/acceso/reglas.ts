import { z } from "zod";
export const nombres = {
  owner: "Propiedad",
  manager: "Recepción",
  stylist: "Profesional",
};
export type Rol = keyof typeof nombres;
export const secciones: Record<Rol, string[]> = {
  owner: [
    "Agenda",
    "Clientas",
    "Servicios",
    "Equipo",
    "Caja",
    "Planes",
    "Reportes",
  ],
  manager: ["Agenda", "Clientas", "Caja"],
  stylist: ["Agenda", "Comisiones"],
};
export const reservados = new Set(
  "agenda api auth login registro onboarding panel salones cuenta servicios equipo clientas caja ajustes precios reportes reservar divinas-salon otro-salon demo admin acceso".split(
    " ",
  ),
);
export function normalizar(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
export const cuenta = z.object({
  email: z.email().max(254),
  password: z
    .string()
    .min(10)
    .max(72)
    .refine((s) => new TextEncoder().encode(s).length <= 72),
});
export const persona = z.string().trim().min(2).max(70);
export const negocio = z.object({
  person: persona,
  title: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .min(3)
    .max(48)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .refine((s) => !reservados.has(s)),
});
export const codigo = z
  .string()
  .trim()
  .regex(/^[0-9a-f]{32}$/);
