import Link from "next/link";
import { Flower2, MapPin } from "lucide-react";
import "./acceso.css";
export const metadata = { title: "Acceso · SalonYa" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <main className="access">
      <div className="accessPhoto">
        <span>
          <MapPin size={17} />
          Divinas Salon · Cali
        </span>
      </div>
      <div className="accessBody">
        <div className="accessBox">
          <Link href="/" className="accessBrand">
            <Flower2 size={30} />
            Salon<em>Ya</em>
          </Link>
          {children}
        </div>
      </div>
    </main>
  );
}
