import { supabase } from "@/integrations/supabase/client";
import type { SharedCourse } from "./course-shares";

// One course, resolved from its share token. The database function is the only
// reader: it returns nothing once the share is revoked, the token is wrong or
// the course has been archived.
export const sharedCourseQuery = (token: string) => ({
  queryKey: ["shared-course", token],
  staleTime: 10 * 60 * 1000,
  queryFn: async (): Promise<SharedCourse | null> => {
    const { data, error } = await (supabase as any).rpc("shared_course", { _token: token });
    if (error) throw error;
    return (data ?? null) as SharedCourse | null;
  },
});
