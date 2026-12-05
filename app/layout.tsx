import type { Metadata } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";
import Session from "@/components/Session";
import "./globals.css";

// Una sola familia, Inter (licencia OFL), servida desde el propio sitio:
// compilar no depende de la red.
const inter = localFont({ src: "./fonts/inter-variable.woff2", variable: "--font-inter", weight: "100 900", display: "swap" });

export const metadata: Metadata = {
  title: { default: "El Bote · Apuestas entre todos", template: "%s · El Bote" },
  description: "Apuestas deportivas con pool compartido: apuesta a 1, X o 2, paga con REDSYS (pruebas) y el bote se reparte entre los que aciertan.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-white font-sans text-tinta">
        {/* La sesión se lee en cada petición: va en Suspense (Cache Components). */}
        <Suspense fallback={<div className="h-[61px] border-b border-line bg-white" />}>
          <Session>{children}</Session>
        </Suspense>
        <footer className="mt-auto border-t border-line">
          <p className="mx-auto max-w-5xl px-4 py-6 text-xs text-muted">
            El Bote es un sitio de práctica (proyecto 1.3.180 de CodeCrypto Academy): los equipos son inventados, los pagos son de prueba en REDSYS y no hay dinero real.
          </p>
        </footer>
      </body>
    </html>
  );
}
