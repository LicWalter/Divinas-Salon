import { z } from "zod";
export const limiteFoto = 800000;
export const idServicio = z.union([
  z.uuid(),
  z.string().regex(/^[a-z]{1,28}$/),
]);
export type FilaServicio = {
  id: string;
  name: string;
  category: string;
  description: string;
  price_cop: number;
  duration_min: number;
  deposit_cop: number | null;
  is_active: boolean;
  online_bookable: boolean;
  sort_order: number;
  revision: number;
  photo_webp: string | null;
  assigned: boolean;
};
const entero = (min: number, max: number, error: string) =>
  z
    .string()
    .regex(/^\d{1,8}$/, error)
    .transform(Number)
    .pipe(z.int().min(min, error).max(max, error));
const texto = (max: number, error: string) =>
  z
    .string()
    .trim()
    .overwrite((v) => v.replace(/\s+/g, " "))
    .min(2, error)
    .max(max, error);
export const datosServicio = z
  .strictObject({
    name: texto(80, "El nombre debe tener entre 2 y 80 caracteres."),
    category: texto(
      48,
      "La categoría debe tener entre 2 y 48 caracteres.",
    ).refine(
      (v) => v.toLowerCase() !== "todos",
      "Elige una categoría distinta de «Todos».",
    ),
    description: z
      .string()
      .trim()
      .max(240, "Usa hasta 240 caracteres en la descripción."),
    price: entero(
      1,
      10000000,
      "Escribe un precio entero de 1 a 10.000.000 COP.",
    ),
    duration: entero(
      5,
      720,
      "La duración debe ser de 5 a 720 minutos enteros.",
    ),
    order: entero(1, 9999, "El orden debe estar entre 1 y 9999."),
    deposit: z
      .string()
      .transform((v) => v || "0")
      .pipe(entero(0, 10000000, "Escribe el anticipo en pesos enteros."))
      .transform((v) => v || null),
    consult: z.boolean(),
  })
  .refine((d) => (d.deposit ?? 0) <= d.price, {
    message: "El anticipo no puede superar el precio.",
    path: ["deposit"],
  });
export function porConsulta(s: FilaServicio) {
  return !s.online_bookable || !!s.deposit_cop || !s.assigned;
}
