"use client";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { X } from "lucide-react";
import { medios, metodos, sumar, type Importes, type Producto } from "./modelo";
import { guardarProducto, registrarPago, cerrarCaja } from "./actions";
import { pesos } from "@/lib/dinero";

function Modal({
  label,
  title,
  children,
}: {
  label: string;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, set] = useState(false);
  return (
    <>
      <button
        className="outline"
        onClick={() => {
          set(true);
          ref.current?.showModal();
        }}
      >
        {label}
      </button>
      <dialog
        ref={ref}
        aria-label={title}
        onClose={() => set(false)}
        className="cajaModal"
      >
        <div className="sheet">
          <button
            className="close"
            aria-label="Cerrar"
            onClick={() => ref.current?.close()}
          >
            <X />
          </button>
          <span className="eyebrow">Caja · Simulación local</span>
          <h2>{title}</h2>
          {open && children}
        </div>
      </dialog>
    </>
  );
}
function Formulario({
  guardar,
  label,
  children,
  bloqueado = false,
}: {
  guardar: (form: FormData) => Promise<string>;
  label: string;
  children: ReactNode;
  bloqueado?: boolean;
}) {
  const [error, set] = useState("");
  const [busy, run] = useTransition();
  return (
    <form
      className="formCaja"
      onSubmit={(event) => {
        event.preventDefault();
        const el = event.currentTarget;
        const form = new FormData(el);
        set("");
        run(async () => {
          try {
            const message = await guardar(form);
            if (message) set(message);
            else el.closest("dialog")?.close();
          } catch {
            set(
              "No se pudo confirmar. Actualiza la página para revisar el estado.",
            );
          }
        });
      }}
    >
      <fieldset disabled={busy}>{children}</fieldset>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy || bloqueado}>
        {busy ? "Guardando…" : label}
      </button>
    </form>
  );
}
export function Editor({ item }: { item?: Producto }) {
  return (
    <Modal
      label={item ? "Editar" : "Nuevo producto"}
      title={item ? "Editar producto" : "Nuevo producto"}
    >
      <Formulario
        label="Guardar producto"
        guardar={(f) =>
          guardarProducto({
            id: item?.id ?? null,
            revision: item?.revision ?? 0,
            name: f.get("name"),
            price: Number(f.get("price")),
            stock: Number(f.get("stock")),
            active: f.has("active"),
          })
        }
      >
        <label>
          Nombre del producto
          <input
            required
            minLength={2}
            maxLength={80}
            name="name"
            defaultValue={item?.name}
          />
        </label>
        <div className="cuentas">
          <label>
            Precio unitario (COP)
            <input
              required
              type="number"
              min={1}
              max={10000000}
              name="price"
              defaultValue={item?.price_cop}
            />
          </label>
          <label>
            Existencias
            <input
              required
              type="number"
              min={0}
              max={1000000}
              name="stock"
              defaultValue={item?.stock ?? 0}
            />
          </label>
        </div>
        <label className="consent">
          <input
            type="checkbox"
            name="active"
            defaultChecked={item?.is_active ?? true}
          />{" "}
          Disponible para vender
        </label>
      </Formulario>
    </Modal>
  );
}
type Datos = { id: string; base: number; productos: Producto[] };
export function Cobro(datos: Datos) {
  return (
    <Modal label="Registrar pago" title="Cobrar visita">
      <Venta {...datos} />
    </Modal>
  );
}
function Venta({ id, base, productos }: Datos) {
  const [qty, cambiar] = useState<Record<string, number>>({});
  const [metodo, seleccionar] = useState("cash");
  const [montos, asignar] = useState<Partial<Importes>>({});
  const catalogo = productos.filter((p) => p.is_active);
  const elegidos = catalogo.filter((p) => qty[p.id] > 0);
  const total =
    base + elegidos.reduce((sum, p) => sum + p.price_cop * qty[p.id], 0);
  const paid =
    metodo === "mixto"
      ? Object.fromEntries(Object.entries(montos).filter(([, n]) => n > 0))
      : { [metodo]: total };
  const diferencia = total - sumar(paid);
  return (
    <Formulario
      label="Confirmar pago"
      bloqueado={diferencia !== 0 || total > 2147483647 || elegidos.length > 50}
      guardar={() =>
        registrarPago({
          id,
          cart: elegidos.map((p) => ({
            id: p.id,
            qty: qty[p.id],
            revision: p.revision,
          })),
          paid,
        })
      }
    >
      <div className="importe">
        <span>Servicios atendidos</span>
        <b>{pesos(base)}</b>
      </div>
      {catalogo.length > 0 && <h4>Productos</h4>}
      {catalogo.map((p) => (
        <label className="productoVenta" key={p.id}>
          <span>
            {p.name}
            <small>
              {pesos(p.price_cop)} · {p.stock} disponibles
            </small>
          </span>
          <input
            type="number"
            aria-label={"Cantidad de " + p.name}
            min={0}
            max={Math.min(999, p.stock)}
            disabled={!p.stock}
            placeholder="0"
            onChange={(e) =>
              cambiar({ ...qty, [p.id]: Number(e.target.value) })
            }
          />
        </label>
      ))}
      <div className="importe" aria-live="polite">
        <strong>Total</strong>
        <strong>{pesos(total)}</strong>
      </div>
      <label>
        Medio de pago
        <select value={metodo} onChange={(e) => seleccionar(e.target.value)}>
          {metodos.map((k) => (
            <option value={k} key={k}>
              {medios[k]}
            </option>
          ))}
          <option value="mixto">Varios medios</option>
        </select>
      </label>
      {metodo === "mixto" && (
        <>
          <div className="cuentas">
            {metodos.map((k) => (
              <label key={k}>
                {medios[k]}
                <input
                  type="number"
                  min={0}
                  max={total}
                  placeholder="0"
                  value={montos[k] ?? ""}
                  onChange={(e) =>
                    asignar({
                      ...montos,
                      [k]:
                        e.target.value === ""
                          ? undefined
                          : Number(e.target.value),
                    })
                  }
                />
              </label>
            ))}
          </div>
          <p role="status">
            {diferencia === 0
              ? "Pago completo"
              : (diferencia > 0 ? "Faltan " : "Sobran ") +
                pesos(Math.abs(diferencia))}
          </p>
        </>
      )}
      {total > 2147483647 || elegidos.length > 50 ? (
        <p role="alert">
          Reduce el total o la cantidad de productos distintos.
        </p>
      ) : (
        <p>
          Se registrará una venta de prueba en la caja de hoy. No se mueve
          dinero.
        </p>
      )}
    </Formulario>
  );
}
export function Cerrar({ day, methods }: { day: string; methods: Importes }) {
  return (
    <Modal label="Cerrar caja" title="Conciliar el día">
      <Conciliar day={day} methods={methods} />
    </Modal>
  );
}
function Conciliar({ day, methods }: { day: string; methods: Importes }) {
  const [counts, set] = useState<Importes>({
    cash: 0,
    card: 0,
    nequi: 0,
    transfer: 0,
  });
  const ok = metodos.every((k) => methods[k] === counts[k]);
  return (
    <Formulario
      label="Confirmar cierre"
      bloqueado={!ok}
      guardar={() => cerrarCaja({ day, counts })}
    >
      <p>
        Ingresa el valor verificado en cada medio para el {day}. El cierre es
        definitivo y bloquea más ventas para ese día.
      </p>
      <div className="cuentas">
        {metodos.map((k) => (
          <label key={k}>
            {medios[k]}
            <small>Esperado {pesos(methods[k])}</small>
            <input
              type="number"
              min="0"
              placeholder="0"
              onChange={(e) => set({ ...counts, [k]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      <p role="status">
        {ok
          ? "Todos los medios cuadran."
          : "Revisa las diferencias por medio de pago."}
      </p>
      <label className="consent">
        <input type="checkbox" required /> Revisé los movimientos y quiero
        cerrar la caja.
      </label>
    </Formulario>
  );
}
