import type { ActionState } from "@/lib/actionState";

export function Alerta({
  state,
  sucesso = "Salvo.",
}: {
  state: ActionState;
  sucesso?: string;
}) {
  if (!state) return null;

  return (
    <div className="space-y-2">
      {state.erro && (
        <p className="rounded-md border border-red-900 bg-red-950 px-3 py-2 text-sm text-red-300">
          {state.erro}
        </p>
      )}
      {state.ok && (
        <p className="rounded-md border border-emerald-900 bg-emerald-950 px-3 py-2 text-sm text-emerald-300">
          {sucesso}
        </p>
      )}
      {state.aviso && (
        <p className="rounded-md border border-amber-900 bg-amber-950 px-3 py-2 text-sm text-amber-300">
          {state.aviso}
        </p>
      )}
    </div>
  );
}
