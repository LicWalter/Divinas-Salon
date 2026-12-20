import { test, expect } from "vitest";
import { problema, cambio, type Turno } from "@/features/jornadas/modelo";
test("Dos turnos contiguos y validación de pausas", () => {
  const t: Turno = {
    opens: "08:00",
    closes: "13:00",
    breaks: [{ opens: "12:00", closes: "12:30", kind: "lunch" }],
  };
  expect(
    problema([{ opens: "13:00", closes: "18:00", breaks: [] }, t]),
  ).toBeNull();
  expect(problema([t, t])).toBeTruthy();
  expect(problema([{ ...t, breaks: [...t.breaks, ...t.breaks] }])).toBeTruthy();
  expect(problema([{ ...t, closes: "12:15" }])).toBeTruthy();
  expect(problema([])).toBeNull();
});
test("Un día de vacaciones es inclusivo y no admite fechas imposibles ni horas UTC en lugar de locales", () => {
  const base = { member: crypto.randomUUID(), revision: 1, tipo: "ausencia" };
  const data = {
    kind: "vacation",
    allDay: true,
    start: "2028-02-29",
    end: "2028-02-29",
  };
  expect(cambio.safeParse({ ...base, data }).success).toBe(true);
  for (const start of ["2027-02-29", "2028-03-01", "2028-02-29T00:00Z"])
    expect(
      cambio.safeParse({ ...base, data: { ...data, start } }).success,
    ).toBe(false);
});
