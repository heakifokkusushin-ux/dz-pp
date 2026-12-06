-- Winter chat is edition-scoped and intentionally independent from Monthly chat.
CREATE TABLE winter_chat (
  id serial PRIMARY KEY,
  edition_id integer NOT NULL REFERENCES winter_editions(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT winter_chat_body_not_empty CHECK (length(btrim(body)) > 0)
);

CREATE INDEX winter_chat_edition_created
  ON winter_chat (edition_id, created_at, id);

COMMENT ON TABLE winter_chat IS
  'Independent edition-scoped public chat for osu!Winter. Never reads or writes Monthly Competition chat.';
