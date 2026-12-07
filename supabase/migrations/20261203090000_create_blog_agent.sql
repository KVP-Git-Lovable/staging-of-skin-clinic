-- Blog Agent (Communications Center > Blog Agent).
-- Additive only: three NEW tables, one NEW helper function and NEW storage policies (the bucket is created separately).
-- No existing table, column, function or policy is changed, so the published build keeps working.

-- Who may use the Blog Agent: active staff whose role has the existing
-- "Communications Center" module ('communications'), and admins.
CREATE OR REPLACE FUNCTION public.blog_agent_can(_action text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_admin_staff()
    OR EXISTS (
      SELECT 1
        FROM public.staff s
        JOIN public.role_module_permissions p ON p.role_id = s.role_id
       WHERE s.auth_user_id = auth.uid()
         AND COALESCE(s.is_active, true)
         AND p.module_key = 'communications'
         AND CASE _action
               WHEN 'view'   THEN p.can_view
               WHEN 'create' THEN p.can_create
               WHEN 'edit'   THEN p.can_edit
               WHEN 'delete' THEN p.can_delete
               ELSE false
             END
    )
  )
$$;

REVOKE ALL ON FUNCTION public.blog_agent_can(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.blog_agent_can(text) TO authenticated, service_role;

CREATE TABLE public.blog_agent_blogs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL DEFAULT '',
  type text NOT NULL DEFAULT 'guide',
  status text NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Waiting', 'Ready')),
  planned_date date,
  intro text NOT NULL DEFAULT '',
  sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  faq jsonb NOT NULL DEFAULT '[]'::jsonb,
  pictures jsonb NOT NULL DEFAULT '[]'::jsonb,
  seo jsonb NOT NULL DEFAULT '{}'::jsonb,
  no_link jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX blog_agent_blogs_status_idx ON public.blog_agent_blogs (status);
CREATE INDEX blog_agent_blogs_created_at_idx ON public.blog_agent_blogs (created_at DESC);

CREATE TABLE public.blog_agent_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.blog_agent_occasions (
  id text PRIMARY KEY,
  name text NOT NULL,
  date date,
  until date,
  yearly boolean NOT NULL DEFAULT false,
  lead integer NOT NULL DEFAULT 21 CHECK (lead BETWEEN 1 AND 365),
  is_on boolean NOT NULL DEFAULT true,
  conf text NOT NULL DEFAULT 'Please check' CHECK (conf IN ('Confirmed', 'Please check')),
  region text NOT NULL DEFAULT '',
  fit text NOT NULL DEFAULT '',
  custom boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.blog_agent_blogs, public.blog_agent_settings, public.blog_agent_occasions TO authenticated;
GRANT ALL ON public.blog_agent_blogs, public.blog_agent_settings, public.blog_agent_occasions TO service_role;

ALTER TABLE public.blog_agent_blogs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_agent_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_agent_occasions ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['blog_agent_blogs', 'blog_agent_settings', 'blog_agent_occasions'] LOOP
    -- Clinic rule: every RLS table carries the restrictive staff-only policy.
    EXECUTE format('CREATE POLICY signed_in_must_be_staff ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.is_active_staff())) WITH CHECK ((SELECT public.is_active_staff()))', t);
    EXECUTE format('CREATE POLICY "Blog agent users can view" ON public.%I FOR SELECT TO authenticated USING ((SELECT public.blog_agent_can(''view'')))', t);
    EXECUTE format('CREATE POLICY "Blog agent users can create" ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT public.blog_agent_can(''create'')))', t);
    EXECUTE format('CREATE POLICY "Blog agent users can edit" ON public.%I FOR UPDATE TO authenticated USING ((SELECT public.blog_agent_can(''edit''))) WITH CHECK ((SELECT public.blog_agent_can(''edit'')))', t);
    EXECUTE format('CREATE POLICY "Blog agent users can delete" ON public.%I FOR DELETE TO authenticated USING ((SELECT public.blog_agent_can(''delete'')))', t);
    EXECUTE format('CREATE TRIGGER update_%s_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column()', t, t);
  END LOOP;
END $$;

-- Storage for blog pictures. The pictures are for a public blog, so they are read by address;
-- each file sits in a folder named with the uploader's id, and only that person may change it.
-- The bucket itself, 'blog-agent-media' (public), is created with the storage tool or in the
-- Storage page, because the migration tool refuses SQL that writes to storage.buckets.
-- These policies only mention the bucket by name, so they can be created before it exists.

CREATE POLICY "Blog agent media are publicly readable"
ON storage.objects FOR SELECT
USING (bucket_id = 'blog-agent-media');

CREATE POLICY "Blog agent users can add media"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'blog-agent-media' AND auth.uid()::text = (storage.foldername(name))[1] AND public.blog_agent_can('create'));

CREATE POLICY "Blog agent users can update their media"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'blog-agent-media' AND auth.uid()::text = (storage.foldername(name))[1] AND public.blog_agent_can('edit'));

CREATE POLICY "Blog agent users can delete their media"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'blog-agent-media' AND auth.uid()::text = (storage.foldername(name))[1] AND public.blog_agent_can('delete'));
