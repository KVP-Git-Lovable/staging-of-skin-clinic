DROP POLICY IF EXISTS "Authenticated staff can read therapy_notes" ON public.therapy_notes;
DROP POLICY IF EXISTS "Authenticated staff can insert therapy_notes" ON public.therapy_notes;
DROP POLICY IF EXISTS "Authenticated staff can update therapy_notes" ON public.therapy_notes;
DROP POLICY IF EXISTS "Authenticated staff can delete therapy_notes" ON public.therapy_notes;

CREATE POLICY "Authenticated staff can read therapy_notes" ON public.therapy_notes
  FOR SELECT TO authenticated
  USING ((SELECT public.is_active_staff()));

CREATE POLICY "Authenticated staff can insert therapy_notes" ON public.therapy_notes
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_active_staff()));

CREATE POLICY "Authenticated staff can update therapy_notes" ON public.therapy_notes
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_active_staff()))
  WITH CHECK ((SELECT public.is_active_staff()));

CREATE POLICY "Authenticated staff can delete therapy_notes" ON public.therapy_notes
  FOR DELETE TO authenticated
  USING ((SELECT public.is_active_staff()));