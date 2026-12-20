"use client";
import { useRef, useState } from "react";
import { Foto } from "@/features/servicios/Foto";
import { dias, orden } from "@/features/jornadas/modelo";
import Image from "next/image";
import Link from "next/link";
import {
  MapPin,
  Star,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  CalendarDays,
  Scissors,
  Hand,
  Eye,
  Flower2,
  LayoutGrid,
  Search,
  Clock3,
  Plus,
  Check,
  ArrowRight,
  Menu,
  X,
  Feather,
  ArrowDown,
  Copy,
} from "lucide-react";
import {
  catalogoFiltrado,
  mensaje,
  type Catalogo,
  type Servicio,
} from "./index";
import { pesos, tiempo } from "@/lib/dinero";
import { Reserva } from "./Reserva";

const ficha = "https://agendapro.com/site/co/divinas/369492";
const mapaPiloto =
  "https://www.google.com/maps/search/?api=1&query=Divinas+Salon+Carrera+90+42-82+Cali+Colombia";
const originales = [
  ["salon", "Interior del salón en Valle del Lili"],
  ["pestanas", "Tratamiento de pestañas"],
  ["labios", "Cuidado de labios"],
  ["mirada", "Extensiones de pestañas"],
  ["extension", "Detalle de las pestañas"],
];
const iconos = [
  ["Todos", LayoutGrid],
  ["Cabello", Scissors],
  ["Uñas", Hand],
  ["Cejas y pestañas", Eye],
  ["Estética", Flower2],
  ["Depilación", Feather],
] as const;
function Whatsapp() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden
    >
      <path d="M3.6 17.3 2.3 22l4.9-1.3A10 10 0 1 0 3.6 17.3Z" />
      <path
        fill="currentColor"
        stroke="none"
        d="M8 6.6c-.7 0-1.7 1.3-1.7 2.7 0 3 4.7 8.3 8.5 8.3 1.3 0 2.7-1 2.8-2.3 0-.5-2.6-1.8-3-1.8-.4 0-1 1.4-1.5 1.4-.7 0-3.9-2.5-3.9-3.7 0-.4 1.1-1.1 1.1-1.6 0-.4-1-3-1.5-3Z"
      />
    </svg>
  );
}
function Logo() {
  return (
    <a href="#inicio" className="brand" aria-label="Divinas Salon, inicio">
      Divinas<span>SALON</span>
    </a>
  );
}
export function Ficha({
  services,
  team,
  sinConexion,
  today,
  numero,
  negocio,
}: Catalogo & {
  negocio?: {
    slug: string;
    name: string;
    intro: string;
    address: string;
    hours: Record<string, string>;
  };
  today: string;
  numero: string;
  sinConexion: boolean;
}) {
  const fotos = negocio
    ? services
        .filter((s) => s.photo)
        .slice(0, 5)
        .map((s) => ["data:image/webp;base64," + s.photo, s.name])
    : originales;
  const mapa = negocio
    ? "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(negocio.address)
    : mapaPiloto;
  const [photo, setPhoto] = useState(0),
    [menu, setMenu] = useState(false),
    [active, setActive] = useState("inicio");
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState("Todos"),
    [selected, setSelected] = useState<Servicio[]>([]);
  const [view, setView] = useState<"booking" | "wa" | "gallery" | null>(null),
    [copied, setCopied] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const [booked, setBooked] = useState(false);
  const categorias = ["Todos", ...new Set(services.map((s) => s.category))].map(
    (name) => [name, iconos.find(([c]) => name === c)?.[1] ?? Flower2] as const,
  );
  const filtered = catalogoFiltrado(services, category, query);
  const variable = (s: Servicio) => (s.maximum ?? s.price) > s.price;
  const total = selected.reduce((a, b) => a + b.price, 0),
    mins = selected.reduce((a, b) => a + b.duration, 0);
  const text =
    "[Prueba de SalonYa] " +
    (selected.length
      ? mensaje(selected, negocio?.name)
      : "Hola, " +
        (negocio?.name ?? "Divinas Salon") +
        ". Quisiera consultar los horarios y servicios disponibles.");
  const manual = selected.some((s) => s.consult);
  function show(v: typeof view) {
    setView(v);
    setBooked(false);
    setCopied(false);
    modal.current?.showModal();
  }
  function toggle(s: Servicio) {
    setSelected((old) =>
      old.includes(s) ? old.filter((i) => i !== s) : [...old, s],
    );
  }
  const arrows = (
    <div className="arrows">
      <button
        aria-label="Foto anterior"
        onClick={() => setPhoto((photo + fotos.length - 1) % fotos.length)}
      >
        <ChevronLeft />
      </button>
      <button
        aria-label="Foto siguiente"
        onClick={() => setPhoto((photo + 1) % fotos.length)}
      >
        <ChevronRight />
      </button>
    </div>
  );
  return (
    <div id="inicio">
      <header>
        <div className="wrap bar">
          {negocio ? (
            <Link className="brand" href="#inicio">
              SalonYa
            </Link>
          ) : (
            <Logo />
          )}
          <nav className={menu ? "open" : ""}>
            {["Inicio", "Servicios", "Galería", "Ubicación"].map((n, i) => {
              const id = ["inicio", "servicios", "galeria", "ubicacion"][i];
              if (id === "galeria" && !fotos.length) return null;
              return (
                <a
                  key={id}
                  href={"#" + id}
                  aria-current={active === id ? "location" : undefined}
                  onClick={() => {
                    setActive(id);
                    setMenu(false);
                  }}
                >
                  {n}
                </a>
              );
            })}
          </nav>
          <div className="actions">
            <button
              className="outline"
              aria-label="WhatsApp"
              onClick={() => show("wa")}
            >
              <Whatsapp />
              <span>WhatsApp</span>
            </button>
            <a
              href="#servicios"
              onClick={() => setActive("servicios")}
              className="primary"
            >
              <CalendarDays size={18} />
              Reservar cita
            </a>
            <button
              aria-label="Menú"
              aria-expanded={menu}
              className="hamburger"
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main>
        {negocio ? (
          <section className="portadaSalon">
            <div className="wrap">
              <div>
                <span className="eyebrow">Reservas de prueba · SalonYa</span>
                <h1>{negocio.name}</h1>
                <p>{negocio.intro}</p>
                <a
                  href={mapa}
                  target="_blank"
                  rel="noreferrer"
                  className="location"
                >
                  <MapPin size={18} />
                  {negocio.address}
                </a>
                <a href="#servicios" className="primary">
                  Ver servicios <ArrowDown size={18} />
                </a>
              </div>
              {fotos.length > 0 && (
                <Image
                  width={288}
                  height={288}
                  src={fotos[0][0]}
                  alt={fotos[0][1]}
                />
              )}
            </div>
          </section>
        ) : (
          <section className="hero">
            <div className="stage">
              <Image
                src={"/divinas/" + fotos[photo][0] + ".webp"}
                alt={fotos[photo][1]}
                fill
                priority
              />
            </div>
            <div className="wrap heroInner">
              <div className="intro">
                <div className="eyebrow">
                  <span />
                  Salón de belleza
                </div>
                <h1>
                  Divinas <em>Salon</em>
                  <svg aria-hidden viewBox="0 0 50 56">
                    <path d="M19 2Q20 25 36 27Q20 28 19 52Q18 28 2 27Q18 25 19 2ZM39 0Q40 11 49 12Q40 13 39 25Q38 13 29 12Q38 11 39 0Z" />
                  </svg>
                </h1>
                <a
                  href={ficha}
                  target="_blank"
                  rel="noreferrer"
                  className="reviews"
                >
                  <span>
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star
                        key={i}
                        size={17}
                        fill="currentColor"
                        strokeWidth={1.2}
                      />
                    ))}
                  </span>
                  <b>4.9</b>
                  <u>48 reseñas</u>
                </a>
                <p className="location">
                  <MapPin size={19} />
                  Carrera 90 #42-82, Valle del Lili, Cali
                </p>
                <div className="heroLinks">
                  <a
                    className="primary"
                    href="#servicios"
                    onClick={() => setActive("servicios")}
                  >
                    Ver servicios <ArrowDown size={18} />
                  </a>
                  <a
                    className="textLink"
                    target="_blank"
                    rel="noreferrer"
                    href={mapa}
                  >
                    Cómo llegar <ArrowUpRight size={17} />
                  </a>
                </div>
              </div>
              <div className="slides">
                <div className="dots">
                  {fotos.map(([n], i) => (
                    <button
                      key={n}
                      onClick={() => setPhoto(i)}
                      aria-label={"Foto " + (i + 1)}
                      aria-pressed={photo === i}
                    >
                      <i />
                    </button>
                  ))}
                </div>
                {arrows}
              </div>
            </div>
          </section>
        )}
        <section id="servicios" className="wrap services">
          <div className="heading">
            <h2>Nuestros servicios</h2>
            <label className="search">
              <Search size={20} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar servicio..."
                aria-label="Buscar servicio"
              />
            </label>
          </div>
          {sinConexion && (
            <p role="status">
              Sin conexión a la agenda. Este catálogo de muestra puede estar
              desactualizado. Recarga la página para reservar.
            </p>
          )}
          <div className="categories">
            {categorias.map(([name, Icon]) => (
              <button
                key={name}
                aria-pressed={category === name}
                onClick={() => setCategory(name)}
              >
                <Icon size={18} />
                {name}
              </button>
            ))}
          </div>
          <div className="cards">
            {filtered.map((s) => {
              const checked = selected.includes(s);
              return (
                <button
                  className="service"
                  key={s.id}
                  aria-pressed={checked}
                  disabled={sinConexion || (!checked && selected.length >= 10)}
                  onClick={() => toggle(s)}
                >
                  <Foto id={s.id} foto={s.photo} piloto={!negocio} />
                  <span className="serviceBody">
                    <strong>{s.name}</strong>
                    {s.description && <small>{s.description}</small>}
                    <small>
                      <Clock3 size={15} />
                      {tiempo(s.duration)}
                    </small>
                    <b>
                      {variable(s) ? "Desde " : ""}
                      {pesos(s.price)}
                    </b>
                    {!!s.deposit && (
                      <small>Anticipo de {pesos(s.deposit)}</small>
                    )}
                    {s.consult && (
                      <span className="consult">
                        <Whatsapp />
                        Por WhatsApp
                      </span>
                    )}
                  </span>
                  <span className="plus">
                    {checked ? <Check size={19} /> : <Plus size={20} />}
                  </span>
                </button>
              );
            })}
          </div>
          {!services.length ? (
            <div className="empty">
              El salón aún no tiene servicios disponibles.
            </div>
          ) : (
            !filtered.length && (
              <div className="empty">
                Sin resultados para esta búsqueda.{" "}
                <button
                  onClick={() => {
                    setQuery("");
                    setCategory("Todos");
                  }}
                >
                  Ver todos
                </button>
              </div>
            )
          )}
          <p className="notice">
            Precios de referencia en pesos colombianos. Confirma el valor final
            con el salón.
          </p>
        </section>
        {fotos.length > 0 && (
          <section className="wrap gallery" id="galeria">
            <h2>Galería</h2>
            <div>
              {fotos.map(([id, label], i) => (
                <button
                  key={i}
                  onClick={() => {
                    setPhoto(i);
                    show("gallery");
                  }}
                >
                  <Image
                    src={negocio ? id : "/divinas/" + id + ".webp"}
                    width={320}
                    height={260}
                    alt={label}
                  />
                </button>
              ))}
            </div>
          </section>
        )}
        <section id="ubicacion">
          <div className="wrap bottom">
            <div>
              <h2>Visítanos</h2>
              <p>
                {negocio?.address ?? "Carrera 90 #42-82, Valle del Lili, Cali"}
              </p>
              <a
                className="textLink"
                href={mapa}
                target="_blank"
                rel="noreferrer"
              >
                Cómo llegar <ArrowUpRight size={18} />
              </a>
            </div>
            <div>
              <h3>Horarios de atención</h3>
              {negocio ? (
                <>
                  {orden.map((d) => (
                    <p key={d}>
                      {dias[d]} · {negocio.hours[d] ?? "Sin jornada"}
                    </p>
                  ))}
                </>
              ) : (
                <>
                  <p>Lunes a sábado · 9:00 a. m. a 8:00 p. m.</p>
                  <p>Domingo · 10:00 a. m. a 5:00 p. m.</p>
                </>
              )}
            </div>
            {!negocio && (
              <a
                className="outline"
                href={ficha}
                target="_blank"
                rel="noreferrer"
              >
                Ver en AgendaPro <ArrowUpRight size={17} />
              </a>
            )}
          </div>
        </section>
      </main>
      <footer className="wrap">
        <span>Propuesta local de SalonYa · Reservas de prueba</span>
        <Link href="/registro">Registrar salón</Link>
        <Link href="/agenda">
          Acceso a SalonYa <ArrowRight size={16} />
        </Link>
      </footer>
      {selected.length > 0 && (
        <aside className="cart">
          <div>
            <b>
              {selected.length}{" "}
              {selected.length === 1 ? "servicio" : "servicios"} ·{" "}
              {selected.some(variable) ? "desde " : ""}
              {pesos(total)}
            </b>
            <small>{tiempo(mins)} en total</small>
          </div>
          <button
            className="primary"
            onClick={() => show(manual ? "wa" : "booking")}
          >
            {manual ? "Consultar" : "Continuar"}
            <ArrowRight size={18} />
          </button>
          <button
            className="clear"
            aria-label="Vaciar selección"
            onClick={() => setSelected([])}
          >
            <X size={18} />
          </button>
        </aside>
      )}
      <dialog
        className={view === "gallery" ? "large" : ""}
        ref={modal}
        onClose={() => {
          if (booked) setSelected([]);
          setView(null);
        }}
        aria-label={view === "gallery" ? "Galería" : "Organiza tu cita"}
        onClick={(e) => {
          if (e.target === e.currentTarget) modal.current?.close();
        }}
      >
        <div className="sheet">
          <button
            className="close"
            aria-label="Cerrar"
            onClick={() => modal.current?.close()}
          >
            <X size={22} />
          </button>
          {view === "gallery" ? (
            <>
              <Image
                className="bigPhoto"
                src={
                  negocio
                    ? fotos[photo][0]
                    : "/divinas/" + fotos[photo][0] + ".webp"
                }
                width={912}
                height={513}
                alt={fotos[photo][1]}
              />
              {arrows}
            </>
          ) : view === "wa" ? (
            <>
              <h2>Consulta por WhatsApp</h2>
              <p>
                Algunos servicios se coordinan con anticipación. El salón debe
                confirmar la hora y el precio de la visita completa.
              </p>
              <blockquote>{text}</blockquote>
              {numero && (
                <p>
                  <strong>WhatsApp de prueba</strong> · El borrador se abrirá en
                  el número de prueba de SalonYa. Solo se envía si pulsas Enviar
                  en WhatsApp.
                </p>
              )}
              {numero ? (
                <a
                  className="primary"
                  href={
                    "https://wa.me/" +
                    numero +
                    "?text=" +
                    encodeURIComponent(text)
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  <Whatsapp />
                  Abrir WhatsApp de prueba
                </a>
              ) : (
                <>
                  <p>
                    El número está pendiente de verificación. Puedes copiar la
                    consulta para enviarla al contacto del salón.
                  </p>
                  <button
                    className="primary"
                    onClick={async () => {
                      await navigator.clipboard.writeText(text);
                      setCopied(true);
                    }}
                  >
                    <Copy size={17} />
                    {copied ? "Mensaje copiado" : "Copiar mensaje"}
                  </button>
                </>
              )}
            </>
          ) : view === "booking" ? (
            <Reserva
              numero={numero}
              onBooked={() => setBooked(true)}
              selected={selected}
              team={team}
              slug={negocio?.slug ?? "divinas-salon"}
              today={today}

              done={() => {
                modal.current?.close();
                setSelected([]);
              }}
            />
          ) : null}
        </div>
      </dialog>
    </div>
  );
}
