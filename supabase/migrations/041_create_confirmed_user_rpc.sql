-- 041: create_confirmed_user RPC (3-arg canonical version)
--
-- The registration page calls this RPC client-side to create a confirmed
-- auth user without sending a verification email. The earlier draft of
-- this migration referenced a non-existent `auth.create_user()` SQL
-- function and wrote into columns (`display_name`, `language_preference`)
-- that do not exist on `public.user_profiles`. This canonical version
-- aligns the migration with the working production function and removes
-- the stale 5-arg overload.

-- Drop the broken 5-arg overload if present so PostgreSQL function
-- resolution can never accidentally pick it.
DROP FUNCTION IF EXISTS public.create_confirmed_user(
  text, text, text, text, text
);

-- Canonical 3-arg implementation (matches what the register page calls).
CREATE OR REPLACE FUNCTION public.create_confirmed_user(
  p_email TEXT,
  p_password TEXT,
  p_display_name TEXT DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = auth, public, extensions
AS $$
DECLARE
  new_user_id UUID;
BEGIN
  INSERT INTO auth.users (
    instance_id, id, aud, role, email,
    encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at,
    confirmation_token, recovery_token,
    email_change_token_new, email_change
  )
  VALUES (
    '00000000-0000-0000-0000-000000000000',
    gen_random_uuid(), 'authenticated', 'authenticated', p_email,
    crypt(p_password, gen_salt('bf')),
    NOW(),
    jsonb_build_object('provider', 'email', 'providers', ARRAY['email']),
    jsonb_build_object(
      'full_name',
      COALESCE(p_display_name, split_part(p_email, '@', 1))
    ),
    NOW(), NOW(),
    '', '', '', ''
  )
  RETURNING id INTO new_user_id;

  INSERT INTO auth.identities (
    id, user_id, provider_id, identity_data, provider,
    last_sign_in_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), new_user_id, p_email,
    jsonb_build_object('sub', new_user_id::text, 'email', p_email),
    'email',
    NOW(), NOW(), NOW()
  );
END;
$$;
