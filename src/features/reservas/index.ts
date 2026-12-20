import { idServicio } from "@/features/servicios/modelo";
import { z } from "zod";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import type catalog from "@/config/catalogo.json";
export type Servicio = (typeof catalog)[number] & {
  description?: string;
  deposit?: number | null;
  photo?: string | null;
  revision?: number;
  maximum?: number;
};
export type Persona = {
  name: string;
  id: string;
  services: string[];
  rates: Record<string, number>;
};
export type Catalogo = { services: Servicio[]; team: Persona[] };
export const seleccion = z
  .array(
    z.strictObject({
      id: idServicio,
      revision: z.int().positive().optional(),
      member: z.uuid().nullable(),
    }),
  )
  .min(1)
  .max(10)
  .refine((a) => new Set(a.map((i) => i.id)).size === a.length);
export const telefono = z
  .string()
  .max(22)
  .transform((value) => parsePhoneNumberFromString(value, "CO")?.number ?? "")
  .pipe(z.string().regex(/^\+573\d{9}$/));
export const nuevaCita = z.strictObject({
  items: seleccion,
  time: z.iso.datetime(),
  name: z.string().trim().min(2).max(70),
  phone: telefono,
  consent: z.literal(true),
  reminders: z.boolean().default(false),
  email: z.email().max(254).optional(),
  challenge: z.string().max(2048).optional(),
  key: z.uuid(),
  token: z.uuid(),
});
export function mensaje(servicios: Servicio[], salon = "Divinas Salon") {
  return (
    "Hola, " +
    salon +
    ". Quisiera consultar disponibilidad y precio para " +
    servicios.map((s) => s.name).join(", ") +
    ". ¿Qué horarios tienen y se requiere algún anticipo?"
  );
}
export function catalogoFiltrado(
  services: Servicio[],
  category: string,
  q: string,
) {
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  return services.filter(
    (s) =>
      (category === "Todos" || s.category === category) &&
      norm(s.name + " " + s.category).includes(norm(q.trim())),
  );
}
