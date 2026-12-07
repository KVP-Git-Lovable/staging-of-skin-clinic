-- Blog Agent cloud sync: versions for conflict detection, and approval / publishing information.
-- Additive and backward-compatible:
--   * only NEW columns, each with a default (nothing is renamed, dropped or made NOT NULL without a default);
--   * the status check is only WIDENED (every value allowed today stays allowed);
--   * NEW trigger functions; the existing updated_at triggers, policies and grants are not touched.
-- The currently published build keeps working: it never sends these columns.

-- 1) Blogs: version + who changed it + approval and publishing information.
ALTER TABLE public.blog_agent_blogs
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS updated_by uuid,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS published_at timestamptz,
  ADD COLUMN IF NOT EXISTS published_url text;

ALTER TABLE public.blog_agent_blogs DROP CONSTRAINT IF EXISTS blog_agent_blogs_status_check;
ALTER TABLE public.blog_agent_blogs
  ADD CONSTRAINT blog_agent_blogs_status_check
  CHECK (status IN ('Draft', 'Waiting', 'In Review', 'Approved', 'Ready', 'Published'));

-- 2) Settings (this holds the Business Profile) and Calendar rows: version + who changed it.
ALTER TABLE public.blog_agent_settings
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS updated_by uuid;

ALTER TABLE public.blog_agent_occasions
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS updated_by uuid;

-- 3) Every update raises the version by one and records who made it. The app saves with
--    "... WHERE id = ? AND version = <the version it last saw>", so a save based on an
--    out-of-date copy matches no row and is reported as a conflict instead of overwriting.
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
