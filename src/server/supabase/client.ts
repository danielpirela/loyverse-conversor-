import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { ServerError } from "../errors";
import type { Database } from "./database.types";

let adminClient: SupabaseClient<Database> | null = null;

function readRequiredServerEnvironment(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new ServerError(
      "configuration_error",
      `Configure ${name} en el archivo .env.local del servidor.`,
    );
  }

  return value;
}

export function getSupabaseAdmin(): SupabaseClient<Database> {
  if (adminClient) {
    return adminClient;
  }

  const url = readRequiredServerEnvironment("SUPABASE_URL");
  const serviceRoleKey = readRequiredServerEnvironment("SUPABASE_SERVICE_ROLE_KEY");

  adminClient = createClient<Database>(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });

  return adminClient;
}
