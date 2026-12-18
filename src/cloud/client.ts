import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/* Conexão com o Supabase. Sem VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY o app segue como antes,
   guardando tudo só no localStorage, e as telas de conta não aparecem. */

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const cloudEnabled = Boolean(url && key);

let client: SupabaseClient | null = null;

/** Cliente do Supabase, criado na primeira chamada; null quando as variáveis não existem. */
export function supa(): SupabaseClient | null {
  if (!cloudEnabled) return null;
  if (!client) {
    client = createClient(url!, key!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // Os links de confirmação e de nova senha voltam com a sessão no endereço.
        detectSessionInUrl: true,
        // Fluxo implícito: o link do e-mail funciona mesmo aberto em outro navegador.
        flowType: 'implicit',
        storageKey: 'aw:auth',
      },
    });
  }
  return client;
}
