import { supabase } from "./supabase";

let offset = 0;
let pending: Promise<number> | null = null;

/** Estima la diferencia entre el reloj del servidor y el del dispositivo. */
export function syncServerTime(): Promise<number> {
  if (!pending) {
    pending = (async () => {
      try {
        const t0 = Date.now();
        const { data, error } = await supabase.rpc("server_now");
        const t1 = Date.now();
        if (!error && data) offset = new Date(data as string).getTime() - (t0 + t1) / 2;
      } catch {
        /* sin sincronizar: offset 0 */
      }
      return offset;
    })();
  }
  return pending;
}

export const serverNow = () => Date.now() + offset;
