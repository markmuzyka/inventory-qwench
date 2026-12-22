import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { inTestProfile } from '@/lib/auth/profile';
import { env } from '@/lib/env';

// The ONLY place that talks to the database.
// It uses the secret service key, which must never reach the browser.
// "server-only" makes the build fail if this file is ever imported by
// code that runs in the browser.
const clients = new Map<string, SupabaseClient>();

function clientFor(schema: 'public' | 'inventory_test'): SupabaseClient {
  let client = clients.get(schema);
  if (!client) {
    client = createClient(env.supabaseUrl(), env.serviceRoleKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
      db: { schema },
    }) as unknown as SupabaseClient;
    clients.set(schema, client);
  }
  return client;
}

// The real data, whoever is signed in. Only for things that do not belong to
// a profile, like counting wrong access codes.
export const mainDb = () => clientFor('public');

// The test profile's own copy (db/test_profile.sql).
export const testDb = () => clientFor('inventory_test');

// The data of the profile that is signed in. A browser with the test cookie
// always gets the test copy. It does not matter here whether the cookie is
// genuine: getAccess() refuses a false one, and it could only lead AWAY from
// the real data.
export function db(): SupabaseClient {
  return inTestProfile() ? testDb() : mainDb();
}
