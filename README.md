# elocal

Find, chat with, and book trusted locals in cities around the world.

Built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Supabase** (Auth, Postgres with RLS, Realtime, Storage).

The site name and shared brand metadata live in one place: `src/config/site.ts`.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Copy environment variables:
   ```bash
   cp .env.example .env.local
   ```
   Fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from your Supabase project (`Project Settings -> API`).

3. Apply the database schema in your Supabase SQL Editor:
   - Run `supabase/migrations/0001_initial_schema.sql`.
   - This creates all tables with **Row Level Security enabled**, anti-self-verification column grants & triggers, booking transition guards, realtime chat publication, rating aggregation triggers, and storage bucket policies.

4. Grant admin access to your admin account (SQL Editor):
   ```sql
   insert into public.admin_users (user_id)
   select id from auth.users where email = 'admin@example.com';
   ```

5. Start the dev server:
   ```bash
   npm run dev
   ```
