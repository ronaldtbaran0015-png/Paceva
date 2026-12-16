# PULSERA — Supabase Backend & Environment Setup

## 1. Environment Variables

Configure the following environment variables (never place your Supabase `service_role` key in frontend code):

```env
VITE_SUPABASE_URL="https://your-project-id.supabase.co"
VITE_SUPABASE_ANON_KEY="your-supabase-anon-or-publishable-key"

# Optional custom OpenStreetMap tile server
VITE_MAP_TILE_URL="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
VITE_MAP_ATTRIBUTION="&copy; OpenStreetMap contributors"
```

## 2. Database Migrations

Run the SQL files in the Supabase Dashboard SQL Editor (or via Supabase CLI) in exact order:

1. `supabase/migrations/001_initial_schema.sql` — Creates `profiles`, `activities`, `activity_points`, `follows`, `kudos`, `comments`, `challenges`, `challenge_participants`, `notifications`, `achievements`, `user_achievements`, constraints, and indexes.
2. `supabase/migrations/002_rls_and_storage.sql` — Enables Row Level Security on all tables, configures `avatars`, `covers`, `activity-photos`, `achievements` Storage buckets + policies, and enables Realtime publication.
3. `supabase/migrations/003_functions_and_triggers.sql` — Adds triggers for automatic challenge progress calculation, achievement unlocking, and social notifications, plus the `join_challenge_and_sync` RPC.
4. `supabase/migrations/004_grants_and_permissions.sql` — Grants explicit PostgreSQL schema, table, and RPC permissions to `anon` and `authenticated` roles.
5. `supabase/seed.sql` — Populates initial monthly/weekly challenges and achievement definitions.

## 3. Supabase Authentication Settings

- Under **Authentication -> Providers**, ensure **Email** is enabled.
- Under **Authentication -> URL Configuration**, add your app's `/reset-password` URL to Redirect URLs so password recovery links redirect properly.
