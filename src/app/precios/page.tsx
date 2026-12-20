import Link from "next/link";
import { pesos } from "@/lib/dinero";
export const metadata = { title: "Planes de SalonYa" };
export default function Precios() {
  return (
    <main className="wrap panel">
      <span className="eyebrow">SalonYa · Demo local</span>
      <h1
        style={{
          fontSize: "clamp(42px,7vw,84px)",
          lineHeight: 1.08,
          maxWidth: "16ch",
          marginBlock: "28px",
        }}
      >
        Tu salón, de la primera cita al cierre de caja
      </h1>
      <p>
        Organiza jornadas, reservas y comisiones en un solo lugar. Prueba Pro
        durante 14 días sin tarjeta.
      </p>
      <div className="tabs">
        <Link className="primary" href="/registro">
          Crear mi salón
        </Link>
        <Link className="outline" href="/login">
          Iniciar sesión
        </Link>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {[
          ["Gratis", 0, "4 cuentas · 100 reservas"],
          ["Pro", 49900, "10 cuentas · 500 reservas"],
          ["Plus", 89900, "Cuentas y reservas ilimitadas"],
        ].map(([name, cost, limits]) => (
          <article key={name}>
            <div>
              <h2 style={{ fontSize: 34 }}>{name}</h2>
              <b>{pesos(Number(cost))} COP / mes</b>
              <p>{limits}</p>
            </div>
          </article>
        ))}
      </div>
      <p>
        Valores de simulación mensual. No se realizan cobros. Los cupos incluyen
        propiedad y recepción.
      </p>
      <Link className="textLink" href="/precios/privacidad">
        Uso de datos
      </Link>
    </main>
  );
}
