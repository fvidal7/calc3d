/** Retorno padrão das server actions, consumido via `useActionState`. */
export type ActionState = { ok?: boolean; erro?: string; aviso?: string } | null;

export const ESTADO_INICIAL: ActionState = null;
