import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare, RefreshCw, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { api } from '../../../api/client';
import type { ApiWinterChat, ApiWinterChatMessage } from '../../../api/types';
import type { AuthUser } from '../NavHeader';
import { PlayerAvatar } from '../player/PlayerAvatar';

const MAX_BODY = 500;
const POLL_INTERVAL_MS = 8_000;

function dateLabel(value: string) {
  const date = new Date(value);
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? 'Today'
    : date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

function timeLabel(value: string) {
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function groupMessages(messages: ApiWinterChatMessage[]) {
  const groups: Array<{ label: string; messages: ApiWinterChatMessage[] }> = [];
  for (const message of messages) {
    const label = dateLabel(message.createdAt);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.messages.push(message);
    else groups.push({ label, messages: [message] });
  }
  return groups;
}

export function WinterChat({ user, onLogin }: { user: AuthUser | null; onLogin: () => void }) {
  const [chat, setChat] = useState<ApiWinterChat | null>(null);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);

  const load = useCallback(async () => {
    const result = await api.winter.chat.list();
    if (!result.ok) { setError(result.error); return; }
    setChat((previous) => {
      if (previous?.messages.length === result.data.messages.length &&
          previous.messages.at(-1)?.id === result.data.messages.at(-1)?.id &&
          previous.status === result.data.status) return previous;
      return result.data;
    });
    setError('');
  }, []);

  useEffect(() => {
    let active = true;
    void load().finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load]);

  useEffect(() => {
    if (chat?.status !== 'live') return;
    const timer = window.setInterval(() => { void load(); }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [chat?.status, load]);

  useEffect(() => {
    if (nearBottom.current) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat?.messages]);

  const send = async () => {
    const body = draft.trim();
    if (!body || sending || body.length > MAX_BODY) return;
    setSending(true);
    setError('');
    const result = await api.winter.chat.post(body);
    setSending(false);
    if (!result.ok) { setError(result.error); return; }
    setDraft('');
    nearBottom.current = true;
    setChat((previous) => previous ? {
      ...previous,
      messages: [...previous.messages, result.data.message].slice(-100),
    } : previous);
  };

  const remove = async (id: number) => {
    if (deletingId !== null) return;
    setDeletingId(id);
    const result = await api.winter.chat.deleteMessage(id);
    setDeletingId(null);
    if (!result.ok) { setError(result.error); return; }
    setChat((previous) => previous ? {
      ...previous,
      messages: previous.messages.filter((message) => message.id !== id),
    } : previous);
  };

  const groups = groupMessages(chat?.messages ?? []);
  const readOnly = chat?.status !== 'live';

  return (
    <section className="overflow-hidden rounded-2xl border border-cyan-300/15 bg-[#0d1526]">
      <header className="flex items-center gap-2.5 border-b border-slate-800/70 px-4 py-3">
        <MessageSquare size={16} className="text-cyan-200" />
        <h2 className="text-sm font-black text-white">#winter-chat</h2>
        <span className="ml-auto text-[10px] font-mono uppercase tracking-wider text-slate-500">
          {chat?.status === 'live' ? 'Live edition' : chat?.status === 'completed' ? 'Read only · completed edition' : 'Waiting for an edition'}
        </span>
        <button type="button" onClick={() => void load()} title="Refresh chat" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white">
          <RefreshCw size={13} />
        </button>
      </header>

      <div ref={listRef} onScroll={() => {
        const element = listRef.current;
        if (element) nearBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
      }} className="h-[360px] overflow-y-auto px-4 py-3">
        {loading ? <p className="py-12 text-center text-xs text-slate-500">Loading Winter chat…</p>
          : groups.length === 0 ? <div className="flex h-full flex-col items-center justify-center gap-2 text-center"><MessageSquare size={28} className="text-slate-700" /><p className="text-sm text-slate-400">No messages yet.</p><p className="text-xs text-slate-600">Start the Winter conversation.</p></div>
            : groups.map((group) => <div key={group.label}>
              <div className="my-3 flex items-center gap-3"><div className="h-px flex-1 bg-slate-800" /><span className="text-[10px] uppercase tracking-wider text-slate-600">{group.label}</span><div className="h-px flex-1 bg-slate-800" /></div>
              {group.messages.map((message, index) => {
                const previous = group.messages[index - 1];
                const compact = previous?.userId === message.userId && new Date(message.createdAt).getTime() - new Date(previous.createdAt).getTime() < 5 * 60_000;
                return <article key={message.id} className={`group flex gap-3 rounded-lg px-2 py-1 hover:bg-slate-800/40 ${compact ? '' : 'mt-3'}`}>
                  <div className="w-8 shrink-0">{compact ? <span className="mt-1 block text-center text-[9px] text-slate-700 opacity-0 group-hover:opacity-100">{timeLabel(message.createdAt)}</span> : <PlayerAvatar userId={message.userId} username={message.username} avatarUrl={message.avatarUrl} size={30} />}</div>
                  <div className="min-w-0 flex-1">
                    {!compact && <div className="mb-1 flex flex-wrap items-center gap-2"><span className={`text-xs font-bold ${user?.id === message.userId ? 'text-amber-300' : message.isAdmin ? 'text-cyan-200' : 'text-white'}`}>{message.username}</span>{message.isAdmin && <span className="inline-flex items-center gap-1 rounded-full border border-cyan-300/20 bg-cyan-300/10 px-1.5 py-0.5 text-[9px] font-bold text-cyan-200"><ShieldCheck size={10} />Admin</span>}<time className="text-[10px] text-slate-600">{timeLabel(message.createdAt)}</time></div>}
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-300">{message.body}</p>
                  </div>
                  {user?.isAdmin && <button type="button" onClick={() => void remove(message.id)} disabled={deletingId === message.id} title="Delete message" className="h-fit rounded p-1 text-slate-600 opacity-0 transition hover:bg-rose-500/10 hover:text-rose-300 group-hover:opacity-100 disabled:opacity-30"><Trash2 size={13} /></button>}
                </article>;
              })}
            </div>)}
        <div ref={bottomRef} />
      </div>

      <footer className="border-t border-slate-800/70 px-4 py-3">
        {error && <p role="alert" className="mb-2 rounded-lg border border-rose-400/20 bg-rose-400/5 px-3 py-2 text-xs text-rose-200">{error}</p>}
        {!chat?.editionId ? <p className="text-center text-xs text-slate-500">Winter chat will open when an edition goes live.</p>
          : readOnly ? <p className="text-center text-xs text-slate-500">This edition has ended. Its chat is available in read-only mode.</p>
            : user ? <div className="flex items-end gap-2">
              <textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send(); } }} rows={1} maxLength={MAX_BODY} placeholder="Message #winter-chat" className="max-h-28 min-h-10 flex-1 resize-y rounded-xl border border-slate-700/70 bg-slate-900/80 px-3 py-2.5 text-sm text-white placeholder-slate-600 outline-none focus:border-cyan-300/50" />
              <button type="button" onClick={() => void send()} disabled={sending || !draft.trim() || draft.trim().length > MAX_BODY} title="Send message (Enter)" className="rounded-xl bg-cyan-300 p-2.5 text-slate-950 transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-40"><Send size={16} /></button>
            </div> : <div className="flex items-center justify-between gap-3"><p className="text-xs text-slate-500">Sign in to join the Winter conversation.</p><button type="button" onClick={onLogin} className="rounded-lg bg-amber-300 px-3 py-2 text-xs font-black text-slate-950 hover:bg-amber-200">Login with osu!</button></div>}
        {user && chat?.status === 'live' && draft.length > MAX_BODY * .8 && <p className="mt-1 text-right text-[10px] text-slate-500">{draft.length}/{MAX_BODY}</p>}
      </footer>
    </section>
  );
}
