import Link from "next/link";
export default function Privacidad() {
  return (
    <main className="wrap panel">
      <span className="eyebrow">SalonYa · Propuesta local</span>
      <h2>Uso de datos</h2>
      <p>
        Usa solo información ficticia. Esta demo no recibe solicitudes reales ni
        está habilitada para atender al público.
      </p>
      <h3>Reservas y avisos</h3>
      <p>
        El nombre y el celular permiten organizar las citas. Los avisos son
        opcionales y se simulan en este equipo. Para retirarlos, pide a
        recepción que use Revocar recordatorios en tu ficha. No se usa este
        permiso para publicidad.
      </p>
      <h3>Preferencias y notas sensibles</h3>
      <p>
        Solo propiedad puede guardar notas de color o alergias con autorización
        específica. Al retirar ese permiso y guardar la ficha se eliminan las
        notas.
      </p>
      <h3>Corrección y eliminación</h3>
      <p>
        Solicita al salón consultar o corregir la ficha. Tras resolver las citas
        abiertas, propiedad puede quitar los identificadores de contacto y las
        notas. El historial de visitas y ventas conserva fechas e importes para
        reportes. Las copias previas requieren gestión separada.
      </p>
      <p>
        La agenda guarda únicamente horas y estados en la pestaña para consulta
        sin conexión. La copia deja de mostrarse al cambiar el día o tras ocho
        horas y se elimina al cerrar sesión.
      </p>
      <p>
        Antes de abrir la beta deben definirse responsable, canal de atención,
        plazos de conservación y proveedores autorizados.
      </p>
      <Link href="/precios" className="textLink">
        Ver planes
      </Link>
    </main>
  );
}
