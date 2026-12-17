-- Blog Agent upgrade (Communications Center > Blog Agent): brings the database to what the
-- current Blog Agent needs. Additive only and safe to run twice.
--   * Nothing is renamed or dropped, and every new column is optional or has a default, so the
--     build that is published today keeps working until the new one is published.
--   * The existing blogs, settings and calendar rows are kept as they are.
--   * Clinic rules: every new table carries the restrictive staff-only policy, and the policies
--     call the helpers through (SELECT ...). Admin is public.is_admin_user().

-- 1. Shared editing: a version number on each row, so two people saving the same blog are
--    noticed instead of one silently overwriting the other. Plus approval and publishing notes,
--    and what the Blog Agent button recorded about a blog it wrote.
ALTER TABLE public.blog_agent_blogs
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS updated_by uuid,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS published_at timestamptz,
  ADD COLUMN IF NOT EXISTS published_url text,
  ADD COLUMN IF NOT EXISTS run_id uuid,
  ADD COLUMN IF NOT EXISTS research jsonb,
  ADD COLUMN IF NOT EXISTS checks jsonb;

-- The old statuses (Draft, Waiting, Ready) stay valid; three are added.
ALTER TABLE public.blog_agent_blogs DROP CONSTRAINT IF EXISTS blog_agent_blogs_status_check;
ALTER TABLE public.blog_agent_blogs
  ADD CONSTRAINT blog_agent_blogs_status_check
  CHECK (status IN ('Draft', 'Waiting', 'In Review', 'Approved', 'Ready', 'Published'));

ALTER TABLE public.blog_agent_settings
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS updated_by uuid;

ALTER TABLE public.blog_agent_occasions
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS updated_by uuid;

CREATE OR REPLACE FUNCTION public.blog_agent_bump_version()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  NEW.version := COALESCE(OLD.version, 1) + 1;
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS zz_blog_agent_blogs_version ON public.blog_agent_blogs;
CREATE TRIGGER zz_blog_agent_blogs_version BEFORE UPDATE ON public.blog_agent_blogs
  FOR EACH ROW EXECUTE FUNCTION public.blog_agent_bump_version();

DROP TRIGGER IF EXISTS zz_blog_agent_settings_version ON public.blog_agent_settings;
CREATE TRIGGER zz_blog_agent_settings_version BEFORE UPDATE ON public.blog_agent_settings
  FOR EACH ROW EXECUTE FUNCTION public.blog_agent_bump_version();

DROP TRIGGER IF EXISTS zz_blog_agent_occasions_version ON public.blog_agent_occasions;
CREATE TRIGGER zz_blog_agent_occasions_version BEFORE UPDATE ON public.blog_agent_occasions
  FOR EACH ROW EXECUTE FUNCTION public.blog_agent_bump_version();

-- 2. The run log of the Blog Agent button: what each run did, chose and was estimated to cost.
CREATE TABLE IF NOT EXISTS public.blog_agent_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mode text NOT NULL DEFAULT 'quick' CHECK (mode IN ('quick', 'deep')),
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'done', 'stopped', 'failed')),
  steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  topics jsonb NOT NULL DEFAULT '[]'::jsonb,
  draft_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  usage jsonb NOT NULL DEFAULT '{}'::jsonb,
  error text,
  started_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS blog_agent_runs_created_at_idx ON public.blog_agent_runs (created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.blog_agent_runs TO authenticated;
GRANT ALL ON public.blog_agent_runs TO service_role;
ALTER TABLE public.blog_agent_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS signed_in_must_be_staff ON public.blog_agent_runs;
CREATE POLICY signed_in_must_be_staff ON public.blog_agent_runs
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_active_staff())) WITH CHECK ((SELECT public.is_active_staff()));
DROP POLICY IF EXISTS "Blog agent users can view" ON public.blog_agent_runs;
CREATE POLICY "Blog agent users can view" ON public.blog_agent_runs
  FOR SELECT TO authenticated USING ((SELECT public.blog_agent_can('view')));
DROP POLICY IF EXISTS "Blog agent users can create" ON public.blog_agent_runs;
CREATE POLICY "Blog agent users can create" ON public.blog_agent_runs
  FOR INSERT TO authenticated WITH CHECK ((SELECT public.blog_agent_can('create')));
DROP POLICY IF EXISTS "Blog agent users can edit" ON public.blog_agent_runs;
CREATE POLICY "Blog agent users can edit" ON public.blog_agent_runs
  FOR UPDATE TO authenticated USING ((SELECT public.blog_agent_can('edit'))) WITH CHECK ((SELECT public.blog_agent_can('edit')));
DROP POLICY IF EXISTS "Blog agent users can delete" ON public.blog_agent_runs;
CREATE POLICY "Blog agent users can delete" ON public.blog_agent_runs
  FOR DELETE TO authenticated USING ((SELECT public.blog_agent_can('delete')));

DROP TRIGGER IF EXISTS update_blog_agent_runs_updated_at ON public.blog_agent_runs;
CREATE TRIGGER update_blog_agent_runs_updated_at BEFORE UPDATE ON public.blog_agent_runs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3. The server's record of what each AI call used. The spending limits (this month, one run's
--    cap, runs a day) are checked against it. Written by the edge functions only.
CREATE TABLE IF NOT EXISTS public.blog_agent_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- The Blog Agent button run this call belongs to; empty for a manual action in the editor.
  run_id uuid,
  user_id uuid,
  -- Which function made the call: write, write-section, fix, research, picture, review, site-...
  fn text NOT NULL,
  model text,
  tokens_in integer NOT NULL DEFAULT 0,
  tokens_out integer NOT NULL DEFAULT 0,
  images integer NOT NULL DEFAULT 0,
  -- True when the AI service sent no token count and a typical size was used instead.
  guessed boolean NOT NULL DEFAULT false,
  -- Estimated rupees for the call, from the rates in the admin's settings at that moment.
  cost_inr numeric(12,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.blog_agent_usage IS
  'Blog Agent: one row per AI call (estimated cost). Written by the edge functions only; the spending limits are checked against it.';
CREATE INDEX IF NOT EXISTS blog_agent_usage_created_idx ON public.blog_agent_usage (created_at DESC);
CREATE INDEX IF NOT EXISTS blog_agent_usage_run_idx ON public.blog_agent_usage (run_id) WHERE run_id IS NOT NULL;

-- People who may use the Blog Agent can read it; nobody but the server can write it.
REVOKE ALL ON public.blog_agent_usage FROM anon, authenticated;
GRANT SELECT ON public.blog_agent_usage TO authenticated;
GRANT ALL ON public.blog_agent_usage TO service_role;
ALTER TABLE public.blog_agent_usage ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS signed_in_must_be_staff ON public.blog_agent_usage;
CREATE POLICY signed_in_must_be_staff ON public.blog_agent_usage
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.is_active_staff())) WITH CHECK ((SELECT public.is_active_staff()));
DROP POLICY IF EXISTS "Blog agent users can view" ON public.blog_agent_usage;
CREATE POLICY "Blog agent users can view" ON public.blog_agent_usage
  FOR SELECT TO authenticated USING ((SELECT public.blog_agent_can('view')));

-- The totals the server checks before each AI call. Days and months are India's.
CREATE OR REPLACE FUNCTION public.blog_agent_usage_totals(_run_id uuid)
RETURNS TABLE (month_inr numeric, run_inr numeric, other_runs_today integer, run_started boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH t AS (
    SELECT date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata' AS month_start,
           date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata' AS day_start
  )
  SELECT
    coalesce((SELECT sum(u.cost_inr) FROM public.blog_agent_usage u, t WHERE u.created_at >= t.month_start), 0),
    coalesce((SELECT sum(u.cost_inr) FROM public.blog_agent_usage u WHERE _run_id IS NOT NULL AND u.run_id = _run_id), 0),
    (SELECT count(DISTINCT u.run_id)::integer FROM public.blog_agent_usage u, t
      WHERE u.run_id IS NOT NULL AND u.run_id IS DISTINCT FROM _run_id AND u.created_at >= t.day_start),
    EXISTS (SELECT 1 FROM public.blog_agent_usage u WHERE _run_id IS NOT NULL AND u.run_id = _run_id)
$$;
REVOKE ALL ON FUNCTION public.blog_agent_usage_totals(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.blog_agent_usage_totals(uuid) TO service_role;

-- "This month" on the Settings page: the total, the number of runs and of AI calls.
CREATE OR REPLACE FUNCTION public.blog_agent_month_spend()
RETURNS TABLE (inr numeric, runs integer, calls integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(sum(u.cost_inr), 0), count(DISTINCT u.run_id)::integer, count(*)::integer
  FROM public.blog_agent_usage u
  WHERE public.blog_agent_can('view')
    AND u.created_at >= date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'
$$;
REVOKE ALL ON FUNCTION public.blog_agent_month_spend() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.blog_agent_month_spend() TO authenticated, service_role;

-- 4. The admin's settings ("policy") live in their own row of blog_agent_settings
--    (key = 'policy'). Everyone who may use the Blog Agent can read it; only an admin can create,
--    change or remove it. The ordinary settings row (key = 'agent') is not affected.
--    These are RESTRICTIVE policies: they narrow the existing ones, they never grant anything.
DROP POLICY IF EXISTS "Only admins create the blog agent policy" ON public.blog_agent_settings;
CREATE POLICY "Only admins create the blog agent policy" ON public.blog_agent_settings
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (key <> 'policy' OR (SELECT public.is_admin_user()));

DROP POLICY IF EXISTS "Only admins change the blog agent policy" ON public.blog_agent_settings;
CREATE POLICY "Only admins change the blog agent policy" ON public.blog_agent_settings
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (key <> 'policy' OR (SELECT public.is_admin_user()))
  WITH CHECK (key <> 'policy' OR (SELECT public.is_admin_user()));

DROP POLICY IF EXISTS "Only admins remove the blog agent policy" ON public.blog_agent_settings;
CREATE POLICY "Only admins remove the blog agent policy" ON public.blog_agent_settings
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (key <> 'policy' OR (SELECT public.is_admin_user()));
