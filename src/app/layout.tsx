import type { Metadata } from "next";
// Tipografías servidas por la propia app: sin recursos de terceros (docs/10 §5).
import "@fontsource-variable/atkinson-hyperlegible-next";
import "@fontsource-variable/atkinson-hyperlegible-mono";
import "@fontsource-variable/lexend";
import "./globals.css";

export const metadata: Metadata = {
  title: "NeoSalud",
  description: "Control clínico y gestión para Servicios de Neonatología / UCIN",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-AR">
      <body>{children}</body>
    </html>
  );
}
