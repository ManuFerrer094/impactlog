import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "ImpactLog",
  description: "Registra tu crecimiento profesional y prepara informes basados en evidencias.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body>
        <div className="page">
          <header className="site-header">
            <Link href="/" className="brand">
              ImpactLog
            </Link>
            <nav>
              <Link href="/">Panel</Link>
              <Link href="/report">Generar informe</Link>
              <Link href="/new" className="button primary">
                Nuevo registro
              </Link>
            </nav>
          </header>
          <main>{children}</main>
        </div>
      </body>
    </html>
  );
}
