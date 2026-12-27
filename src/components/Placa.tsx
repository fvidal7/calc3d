import Image from "next/image";

/**
 * Miniatura da placa ou render, sobre o tom da mesa da impressora. As imagens do
 * slicer têm fundo transparente: direto no fundo escuro, peça preta sumiria.
 */
export function Placa({
  src,
  alt = "",
  cobrir = false,
  className = "",
}: {
  src: string | null;
  /** Vazio quando o nome da peça está escrito ao lado. */
  alt?: string;
  /** Render e foto preenchem o quadro; placa aparece inteira. */
  cobrir?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`block aspect-square shrink-0 overflow-hidden rounded-lg ${
        src ? "bg-[#d9d6ce]" : "border border-zinc-800 bg-zinc-900"
      } ${className}`}
    >
      {src ? (
        <Image
          src={src}
          alt={alt}
          width={420}
          height={420}
          // A miniatura já é pequena e vem do banco; só os renders (2000 px) e
          // as fotos valem passar pelo redimensionador.
          unoptimized={src.startsWith("/api/miniatura/")}
          className={`size-full ${cobrir ? "object-cover" : "object-contain"}`}
        />
      ) : (
        <span className="grid size-full place-items-center text-xs text-zinc-500">
          sem imagem
        </span>
      )}
    </span>
  );
}
