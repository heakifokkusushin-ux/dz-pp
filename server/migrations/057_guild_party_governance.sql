-- Party governance: leader-approved join requests, voluntary leave, Guild review,
-- and time-boxed member expulsion meetings.

CREATE TABLE guild_party_join_requests (
  id uuid PRIMARY KEY,
  party_id uuid NOT NULL REFERENCES guild_parties(id) ON DELETE CASCADE,
  applicant_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'PENDING',
  requested_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by integer REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT guild_party_join_request_status_valid
    CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED'))
);

CREATE UNIQUE INDEX guild_party_join_requests_pending_idx
  ON guild_party_join_requests (party_id, applicant_user_id)
  WHERE status = 'PENDING';

CREATE INDEX guild_party_join_requests_party_idx
  ON guild_party_join_requests (party_id, status, requested_at DESC);

CREATE TABLE guild_party_guild_reviews (
  id uuid PRIMARY KEY,
  party_id uuid NOT NULL REFERENCES guild_parties(id) ON DELETE CASCADE,
  target_user_id integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  requested_by integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  cause text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING',
  response_note text NOT NULL DEFAULT '',
  requested_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by integer REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT guild_party_guild_review_status_valid
    CHECK (status IN ('PENDING', 'MORE_DETAILS', 'APPROVED_EXPELLED', 'REJECTED'))
);

CREATE INDEX guild_party_guild_reviews_status_idx
  ON guild_party_guild_reviews (status, requested_at DESC);

CREATE TABLE guild_party_expulsion_meetings (
  id uuid PRIMARY KEY,
  party_id uuid NOT NULL REFERENCES guild_parties(id) ON DELETE CASCADE,
  target_user_id integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  opened_by integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  opened_at timestamptz NOT NULL DEFAULT now(),
  closes_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'OPEN',
  resolved_at timestamptz,
  CONSTRAINT guild_party_expulsion_meeting_status_valid
    CHECK (status IN ('OPEN', 'EXPELLED', 'KEPT', 'CANCELLED')),
  CONSTRAINT guild_party_expulsion_meeting_window_valid
    CHECK (closes_at > opened_at)
);

CREATE UNIQUE INDEX guild_party_expulsion_meetings_open_idx
  ON guild_party_expulsion_meetings (party_id, target_user_id)
  WHERE status = 'OPEN';

CREATE TABLE guild_party_expulsion_votes (
  meeting_id uuid NOT NULL REFERENCES guild_party_expulsion_meetings(id) ON DELETE CASCADE,
  voter_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  choice text NOT NULL,
  voted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (meeting_id, voter_user_id),
  CONSTRAINT guild_party_expulsion_vote_choice_valid
    CHECK (choice IN ('EXPEL', 'KEEP', 'NOT_MY_BUSINESS'))
);

CREATE INDEX guild_party_expulsion_votes_meeting_idx
  ON guild_party_expulsion_votes (meeting_id, choice);
