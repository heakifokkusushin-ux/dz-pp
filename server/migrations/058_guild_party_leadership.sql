-- Three-day Party leadership succession election.

CREATE TABLE guild_party_leadership_elections (
  id uuid PRIMARY KEY,
  party_id uuid NOT NULL REFERENCES guild_parties(id) ON DELETE CASCADE,
  outgoing_leader_user_id integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  opened_at timestamptz NOT NULL DEFAULT now(),
  closes_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'OPEN',
  resolved_at timestamptz,
  elected_user_id integer REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT guild_party_leadership_election_status_valid CHECK (status IN ('OPEN', 'RESOLVED')),
  CONSTRAINT guild_party_leadership_election_window_valid CHECK (closes_at > opened_at)
);

CREATE UNIQUE INDEX guild_party_leadership_elections_open_idx
  ON guild_party_leadership_elections (party_id)
  WHERE status = 'OPEN';

CREATE TABLE guild_party_leadership_votes (
  election_id uuid NOT NULL REFERENCES guild_party_leadership_elections(id) ON DELETE CASCADE,
  voter_user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  candidate_user_id integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  voted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (election_id, voter_user_id)
);

CREATE INDEX guild_party_leadership_votes_candidate_idx
  ON guild_party_leadership_votes (election_id, candidate_user_id);
