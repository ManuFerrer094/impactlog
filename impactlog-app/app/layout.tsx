import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Engineering Growth",
  description: "Panel y registro semanal local para la base de conocimiento engineering-growth.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body>
        <div className="page">
          <header className="site-header">
            <Link href="/" className="brand">
              Engineering Growth
            </Link>
            <nav>
              <Link href="/">Panel</Link>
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
