-- 003 was meant to copy `body` into `content` but its WHERE clause was reversed, so it copied nothing.
UPDATE notes SET content = body WHERE content IS NULL;
