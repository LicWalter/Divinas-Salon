export const zona = "America/Bogota";
export function fecha(d = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: zona }).format(d);
}
export function avanzar(d: string, n: number) {
  return fecha(new Date(Date.parse(d + "T12:00:00-05:00") + 86400000 * n));
}
export function dia(d: string) {
  return new Date(d + "T12:00:00-05:00").toLocaleDateString("es-CO", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: zona,
  });
}
export function hora(d: string) {
  return new Date(d).toLocaleTimeString("es-CO", {
    timeZone: zona,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}
