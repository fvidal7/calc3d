"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Item = { href: string; label: string };
type Grupo = { id: string; label: string; itens: Item[] };

const CONFIGURACOES: Item = { href: "/configuracoes", label: "Configurações" };

/** O que se usa a cada impressão fica à mostra, a um clique. */
const PRINCIPAIS: Item[] = [
  { href: "/", label: "Início" },
  { href: "/catalogo", label: "Catálogo" },
  { href: "/listas", label: "Listas" },
  { href: "/impressoes", label: "Histórico" },
  { href: "/filamentos", label: "Rolos" },
];

/**
 * O resto continua inteiro, só que guardado. "Preços de filamento" mora em
 * Cadastros, não em Vendas: é o histórico do que VOCÊ pagou por rolo, não o
 * preço que você cobra.
 */
const GRUPOS: Grupo[] = [
  {
    id: "vendas",
    label: "Vendas",
    itens: [
      { href: "/vendas", label: "Pedidos" },
      { href: "/produtos", label: "Produtos e preços" },
      { href: "/projetos", label: "Projetos" },
      { href: "/painel", label: "Painel de custos" },
    ],
  },
  {
    id: "cadastros",
    label: "Cadastros",
    itens: [
      { href: "/impressoras", label: "Impressoras" },
      { href: "/pecas", label: "Peças compradas" },
      { href: "/precos", label: "Preços de filamento" },
    ],
  },
];

function estaAtivo(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

const BOTAO = "rounded-md px-3 py-1.5 text-sm transition";
const BOTAO_ATIVO = "bg-zinc-800 font-medium text-zinc-100";
const BOTAO_INATIVO = "text-zinc-400 hover:text-zinc-100";

export function Nav() {
  const pathname = usePathname();
  const [aberto, setAberto] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);

  // Navegou: o menu que estava aberto não faz mais sentido na tela nova.
  useEffect(() => {
    setAberto(null);
  }, [pathname]);

  useEffect(() => {
    if (!aberto) return;

    const clicouFora = (e: MouseEvent) => {
      if (!navRef.current?.contains(e.target as Node)) setAberto(null);
    };
    const apertouEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberto(null);
    };

    document.addEventListener("mousedown", clicouFora);
    document.addEventListener("keydown", apertouEsc);
    return () => {
      document.removeEventListener("mousedown", clicouFora);
      document.removeEventListener("keydown", apertouEsc);
    };
  }, [aberto]);

  return (
    <nav
      ref={navRef}
      className="sticky top-0 z-10 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-1 px-4 py-3">
        <Link href="/" className="mr-4 flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-md bg-orange-600 text-sm font-bold text-white">
            3D
          </span>
          <span className="text-sm font-semibold text-zinc-100">Calc3D</span>
        </Link>

        {PRINCIPAIS.map((item) => {
          const ativo = estaAtivo(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={ativo ? "page" : undefined}
              className={`${BOTAO} ${ativo ? BOTAO_ATIVO : BOTAO_INATIVO}`}
            >
              {item.label}
            </Link>
          );
        })}

        <span aria-hidden="true" className="mx-2 h-5 w-px bg-zinc-800" />

        {GRUPOS.map((grupo) => {
          const grupoAtivo = grupo.itens.some((i) =>
            estaAtivo(pathname, i.href),
          );
          const estaAberto = aberto === grupo.id;

          return (
            <div key={grupo.id} className="relative">
              <button
                type="button"
                aria-expanded={estaAberto}
                aria-controls={`menu-${grupo.id}`}
                onClick={() => setAberto(estaAberto ? null : grupo.id)}
                // Com um menu já aberto, passar o mouse troca de menu — é como
                // uma barra de menus se comporta, sem exigir clique a cada vez.
                onMouseEnter={() => aberto && setAberto(grupo.id)}
                className={`${BOTAO} flex items-center gap-1 ${
                  grupoAtivo || estaAberto ? BOTAO_ATIVO : BOTAO_INATIVO
                }`}
              >
                {grupo.label}
                <svg
                  viewBox="0 0 12 12"
                  aria-hidden="true"
                  className={`size-3 transition-transform ${
                    estaAberto ? "rotate-180" : ""
                  }`}
                >
                  <path
                    d="M3 4.5 6 7.5 9 4.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>

              {estaAberto && (
                <ul
                  id={`menu-${grupo.id}`}
                  className="absolute left-0 top-full z-20 mt-1 min-w-48 rounded-lg border border-zinc-800 bg-zinc-900 p-1 shadow-xl shadow-black/50"
                >
                  {grupo.itens.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={`block rounded-md px-3 py-1.5 text-sm transition ${
                          estaAtivo(pathname, item.href)
                            ? "bg-zinc-800 font-medium text-zinc-100"
                            : "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-100"
                        }`}
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}

        <Link
          href={CONFIGURACOES.href}
          aria-label={CONFIGURACOES.label}
          title={CONFIGURACOES.label}
          className={`${BOTAO} ml-auto grid size-8 place-items-center px-0 ${
            estaAtivo(pathname, CONFIGURACOES.href)
              ? BOTAO_ATIVO
              : BOTAO_INATIVO
          }`}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
            <path
              d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
            />
            <path
              d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
      </div>
    </nav>
  );
}
