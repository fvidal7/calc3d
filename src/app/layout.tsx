import type { Metadata } from "next";
import { AvisoProvider } from "@/components/Aviso";
import { Nav } from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Calc3D — controle de impressões 3D",
  description:
    "Controle de impressões, filamentos e custos de impressão 3D, rodando localmente.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>
        <Nav />
        <AvisoProvider>
          <main className="mx-auto max-w-6xl px-4 pt-8 pb-24">{children}</main>
        </AvisoProvider>
      </body>
    </html>
  );
}
