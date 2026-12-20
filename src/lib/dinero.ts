export function pesos(n: number) {
  return (
    "$" + new Intl.NumberFormat("es-CO", { useGrouping: "always" }).format(n)
  );
}
export function comision(valor: number, bps: number) {
  if (
    !Number.isSafeInteger(valor) ||
    valor < 0 ||
    !Number.isInteger(bps) ||
    bps < 0 ||
    bps > 10000
  )
    throw Error("Importe inválido");
  return Number((BigInt(valor) * BigInt(bps) + 5000n) / 10000n);
}
export function tiempo(min: number) {
  return [
    min >= 60 ? Math.floor(min / 60) + " h" : "",
    min % 60 ? (min % 60) + " min" : "",
  ]
    .filter(Boolean)
    .join(" ");
}
