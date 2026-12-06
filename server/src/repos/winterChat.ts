import { pool } from '../db.js';

export interface WinterChatMessageRow {
  id: number;
  edition_id: number;
  user_id: number;
  body: string;
  created_at: Date;
  username: string;
  avatar_url: string | null;
  is_admin: boolean;
}

const SELECT = `
  SELECT m.id,m.edition_id,m.user_id,m.body,m.created_at,
         u.username,u.avatar_url,u.is_admin
  FROM winter_chat m JOIN users u ON u.id=m.user_id
`;

export async function getWinterChat() {
  const { rows: editions } = await pool.query<{ id: number; status: 'live' | 'completed' }>(
    `SELECT id,status FROM winter_editions WHERE status IN ('live','completed')
     ORDER BY CASE status WHEN 'live' THEN 0 ELSE 1 END,created_at DESC LIMIT 1`,
  );
  const edition = editions[0];
  if (!edition) return { editionId: null, status: null, messages: [] };

  const { rows } = await pool.query<WinterChatMessageRow>(
    `SELECT * FROM (${SELECT} WHERE m.edition_id=$1
      ORDER BY m.created_at DESC,m.id DESC LIMIT 100) recent
     ORDER BY created_at ASC,id ASC`,
    [edition.id],
  );
  return { editionId: edition.id, status: edition.status, messages: rows.map(toApiWinterChatMessage) };
}

/** Serializes posting with event closure so a message cannot be added after lock. */
export async function postWinterChat(userId: number, body: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: editions } = await client.query<{ id: number }>(
      "SELECT id FROM winter_editions WHERE status='live' ORDER BY created_at DESC LIMIT 1 FOR UPDATE",
    );
    const edition = editions[0];
    if (!edition) { await client.query('ROLLBACK'); return null; }
    const { rows } = await client.query<{ id: number }>(
      'INSERT INTO winter_chat (edition_id,user_id,body) VALUES ($1,$2,$3) RETURNING id',
      [edition.id, userId, body],
    );
    const { rows: messages } = await client.query<WinterChatMessageRow>(
      `${SELECT} WHERE m.id=$1`, [rows[0].id],
    );
    await client.query('COMMIT');
    return messages[0] ? toApiWinterChatMessage(messages[0]) : null;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally { client.release(); }
}

export async function deleteWinterChatMessage(id: number): Promise<boolean> {
  const { rowCount } = await pool.query('DELETE FROM winter_chat WHERE id=$1', [id]);
  return (rowCount ?? 0) > 0;
}

export function toApiWinterChatMessage(row: WinterChatMessageRow) {
  return {
    id: row.id,
    editionId: row.edition_id,
    userId: row.user_id,
    username: row.username,
    avatarUrl: row.avatar_url ?? '',
    isAdmin: row.is_admin,
    body: row.body,
    createdAt: row.created_at.toISOString(),
  };
}
