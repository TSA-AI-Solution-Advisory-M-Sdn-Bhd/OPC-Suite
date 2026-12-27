-- 036: Add custom AI prompt field for user personalization

ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS custom_ai_prompt TEXT DEFAULT '';
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS email_ai_prompt TEXT DEFAULT '';
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS whatsapp_ai_prompt TEXT DEFAULT '';

COMMENT ON COLUMN user_profiles.custom_ai_prompt IS 'User custom system prompt appended to all AI interactions';
COMMENT ON COLUMN user_profiles.email_ai_prompt IS 'User custom prompt for email auto-reply AI';
COMMENT ON COLUMN user_profiles.whatsapp_ai_prompt IS 'User custom prompt for WhatsApp auto-reply AI';
