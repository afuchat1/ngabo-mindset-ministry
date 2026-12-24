import { supabase } from "@/integrations/supabase/client";
import type { SharedLetter } from "./letter-shares";

// One letter, resolved from its share token. The database function is the only
// reader: it returns nothing once the share is revoked or the token is wrong.
export const sharedLetterQuery = (token: string) => ({
  queryKey: ["shared-letter", token],
  staleTime: 10 * 60 * 1000,
  queryFn: async (): Promise<SharedLetter | null> => {
    const { data, error } = await (supabase as any).rpc("shared_letter", { _token: token });
    if (error) throw error;
    return (data ?? null) as SharedLetter | null;
  },
});
