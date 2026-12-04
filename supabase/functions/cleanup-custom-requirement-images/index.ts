import { createClient } from "npm:@supabase/supabase-js@2";

const BUCKET = "custom-requirement-images";
const RETENTION_MS = 15 * 24 * 60 * 60 * 1000;
const SUBMISSION_FOLDER = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const IMAGE_FILE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png)$/;
const PAGE_SIZE = 1000;

interface StorageEntry {
  id: string | null;
  name: string;
  created_at: string | null;
}

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const expectedSecret = Deno.env.get("CUSTOM_REQUIREMENT_CLEANUP_SECRET");
  if (!expectedSecret) {
    console.error("CUSTOM_REQUIREMENT_CLEANUP_SECRET is not configured.");
    return jsonResponse({ error: "Cleanup is not configured" }, 500);
  }

  if (req.headers.get("x-cleanup-secret") !== expectedSecret) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("Cleanup function is missing Supabase server configuration.");
    return jsonResponse({ error: "Cleanup is not configured" }, 500);
  }

  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const storage = db.storage.from(BUCKET);
  const cutoff = Date.now() - RETENTION_MS;
  let removedCount = 0;

  try {
    const folders: string[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await storage.list("", {
        limit: PAGE_SIZE,
        offset,
        sortBy: { column: "name", order: "asc" },
      });

      if (error) throw error;

      const entries = (data ?? []) as StorageEntry[];
      folders.push(
        ...entries
          .filter((entry) => entry.id === null && SUBMISSION_FOLDER.test(entry.name))
          .map((entry) => entry.name),
      );

      if (entries.length < PAGE_SIZE) break;
    }

    for (const folder of folders) {
      const files: StorageEntry[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error } = await storage.list(folder, {
          limit: PAGE_SIZE,
          offset,
          sortBy: { column: "name", order: "asc" },
        });

        if (error) throw error;

        const entries = (data ?? []) as StorageEntry[];
        files.push(...entries.filter((entry) => entry.id !== null));
        if (entries.length < PAGE_SIZE) break;
      }

      const expiredPaths = files
        .filter((file) => {
          if (!IMAGE_FILE.test(file.name) || !file.created_at) return false;
          const createdAt = new Date(file.created_at).getTime();
          return Number.isFinite(createdAt) && createdAt <= cutoff;
        })
        .map((file) => `${folder}/${file.name}`);

      if (!expiredPaths.length) continue;

      const { data: submission, error: submissionError } = await db
        .from("custom_requirement_submissions")
        .select("reference_image_paths")
        .eq("id", folder)
        .maybeSingle();

      if (submissionError) throw submissionError;

      if (submission) {
        const expiredSet = new Set(expiredPaths);
        const remainingPaths = ((submission.reference_image_paths ?? []) as string[])
          .filter((path) => !expiredSet.has(path));

        const { error: updateError } = await db
          .from("custom_requirement_submissions")
          .update({ reference_image_paths: remainingPaths })
          .eq("id", folder);

        if (updateError) throw updateError;
      }

      const { error: removeError } = await storage.remove(expiredPaths);
      if (removeError) throw removeError;

      removedCount += expiredPaths.length;
    }

    return jsonResponse({ ok: true, removedCount }, 200);
  } catch (error) {
    console.error("Custom requirement image cleanup failed:", error);
    return jsonResponse({ error: "Image cleanup failed" }, 500);
  }
});
