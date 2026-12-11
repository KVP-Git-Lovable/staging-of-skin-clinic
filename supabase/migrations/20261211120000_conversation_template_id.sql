-- Remember which approved template an outbound WhatsApp message was sent from, so the bot can tell
-- that a patient's next message is a reply to a marketing template. Additive and nullable: nothing
-- that reads whatsapp_conversations today changes.
ALTER TABLE public.whatsapp_conversations ADD COLUMN IF NOT EXISTS template_id uuid;
CREATE INDEX IF NOT EXISTS whatsapp_conversations_template_idx
  ON public.whatsapp_conversations (phone, created_at DESC) WHERE template_id IS NOT NULL;
