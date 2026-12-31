-- Gives students from before usernames came with an account one made from their name, the same way as
-- modules/people/make-username.ts does for new accounts.
DO $$
DECLARE
  student record;
  base text;
  candidate text;
BEGIN
  FOR student IN
    SELECT u.id, u.name FROM "user" u WHERE NOT EXISTS (SELECT 1 FROM username n WHERE n.user_id = u.id) ORDER BY u.created_at
  LOOP
    base := regexp_replace(lower(regexp_replace(normalize(student.name, NFKD), '[\u0300-\u036f]', '', 'g')), '[^a-z0-9]+', '_', 'g');
    base := rtrim(left(regexp_replace(base, '^[_0-9]+', ''), 20), '_');
    candidate := base;
    WHILE length(candidate) < 3 OR EXISTS (SELECT 1 FROM username n WHERE n.username = candidate) LOOP
      candidate := rtrim(left(coalesce(nullif(base, ''), 'student'), 13), '_') || '_' || (100000 + floor(random() * 900000))::int;
    END LOOP;
    INSERT INTO username (user_id, username) VALUES (student.id, candidate);
  END LOOP;
END $$;
