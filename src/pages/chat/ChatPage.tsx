import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, Users, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../utils/supabase';

type Person = { id: string; name: string };
type Room = { id: string; title: string; grouped: boolean; preview: string | null; updated: string };
type Inbox = { people: Person[]; rooms: Room[] };
type Message = { id: number; sender: string; author: string; body: string; sent_at: string };
type History = { messages: Message[]; more: boolean };
type Mode = 'direct' | 'group';

const button = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50';
const primary = 'rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const errorText = (error: unknown) => error && typeof error === 'object' && 'message' in error
  ? String(error.message) : 'Could not connect to Chat. Please try again.';

function useRefresh(load: () => Promise<void>) {
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      await load();
      if (!stopped) timer = setTimeout(refresh, 2000);
    }
    void refresh();
    return () => { stopped = true; clearTimeout(timer); };
  }, [load]);
}

export function ChatPage() {
  const { session } = useAuth();
  if (!session?.activityToken) return <p role="status">Sign out and sign in again to open Chat.</p>;
  return <Workspace key={session.activityToken} token={session.activityToken} actor={session.role + ':' + session.id} />;
}

function Workspace({ token, actor }: { token: string; actor: string }) {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [error, setError] = useState('');
  const [unreadRooms, setUnreadRooms] = useState<Set<string>>(() => new Set());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const version = useRef(0);
  const roomUpdates = useRef(new Map<string, string>());
  const inboxInitialized = useRef(false);
  const audioContext = useRef<AudioContext | null>(null);
  const prepareAudio = useCallback(async () => {
    if (!window.AudioContext) return;
    if (!audioContext.current || audioContext.current.state === 'closed') {
      audioContext.current = new window.AudioContext();
    }
    if (audioContext.current.state === 'suspended') await audioContext.current.resume();
  }, []);
  const playTing = useCallback(() => {
    const context = audioContext.current;
    if (!soundEnabled || !context || context.state !== 'running') return;
    const now = context.currentTime;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(880, now);
    tone.frequency.exponentialRampToValueAtTime(1174, now + 0.13);
    volume.gain.setValueAtTime(0.0001, now);
    volume.gain.exponentialRampToValueAtTime(0.035, now + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    tone.connect(volume);
    volume.connect(context.destination);
    tone.start(now);
    tone.stop(now + 0.29);
    tone.onended = () => { tone.disconnect(); volume.disconnect(); };
  }, [soundEnabled]);
  useEffect(() => {
    const activateAudio = () => { void prepareAudio(); };
    window.addEventListener('pointerdown', activateAudio, { once: true });
    window.addEventListener('keydown', activateAudio, { once: true });
    return () => {
      window.removeEventListener('pointerdown', activateAudio);
      window.removeEventListener('keydown', activateAudio);
    };
  }, [prepareAudio]);
  useEffect(() => () => { void audioContext.current?.close(); }, []);
  const refresh = useCallback(async () => {
    const current = ++version.current;
    try {
      const { data, error } = await supabase.rpc('chat_inbox', { p_token: token });
      if (error) throw error;
      if (current === version.current) {
        const nextInbox = data as Inbox;
        const changedRooms = nextInbox.rooms.filter(room => {
          const previousUpdate = roomUpdates.current.get(room.id);
          return inboxInitialized.current && previousUpdate !== undefined
            && previousUpdate !== room.updated && room.id !== selected;
        });
        if (changedRooms.length) {
          setUnreadRooms(previous => new Set([...previous, ...changedRooms.map(room => room.id)]));
          playTing();
        }
        roomUpdates.current = new Map(nextInbox.rooms.map(room => [room.id, room.updated]));
        inboxInitialized.current = true;
        setInbox(nextInbox);
        setError('');
      }
    } catch (e) { if (current === version.current) setError(errorText(e)); }
  }, [playTing, selected, token]);
  useRefresh(refresh);
  const room = inbox?.rooms.find(item => item.id === selected);
  const notifyIncoming = useCallback((roomId: string) => {
    if (roomId !== selected) {
      setUnreadRooms(previous => new Set(previous).add(roomId));
    }
    playTing();
  }, [playTing, selected]);
  const markRead = (roomId: string) => {
    setUnreadRooms(previous => {
      if (!previous.has(roomId)) return previous;
      const next = new Set(previous);
      next.delete(roomId);
      return next;
    });
  };
  return <>
    {error && <p className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
    <div className="chat-workspace grid min-h-[min(68vh,660px)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:grid-cols-[minmax(240px,30%)_1fr]">
      <aside className="chat-sidebar border-b border-slate-200 md:border-b-0 md:border-r">
        <div className="space-y-3 border-b border-slate-200 bg-white/70 p-4">
          <h2 className="font-semibold">Conversations</h2>
          <div className="flex flex-wrap gap-2">
            <button className={button} disabled={!inbox} onClick={() => setMode('direct')}>New message</button>
            <button className={button} disabled={!inbox} onClick={() => setMode('group')}>New group</button>
          </div>
        </div>
        <div className="chat-conversation-list max-h-40 overflow-y-auto p-1.5 md:max-h-[59vh]">
          {inbox?.rooms.map(item => {
            const Icon = item.grouped ? Users : MessageSquare;
            const unread = unreadRooms.has(item.id);
            return <button key={item.id} aria-pressed={!mode && selected === item.id}
              className={`chat-conversation flex w-full items-center gap-3 p-3 text-left transition-colors ${!mode && selected === item.id ? 'chat-selected' : ''} ${unread ? 'chat-unread' : ''}`}
              onClick={() => { setMode(null); setSelected(item.id); markRead(item.id); }}>
              <Icon size={18} className="shrink-0 text-blue-800" />
              <span className="chat-conversation-copy min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><strong className="block truncate text-sm">{item.title}</strong>
                {unread && <span className="chat-new-badge">New</span>}</span>
                <span className="block truncate text-xs text-slate-500">{item.preview || 'No messages yet'}</span></span>
            </button>;
          })}
          {!inbox?.rooms.length && <p className="p-4 text-sm text-slate-500">{inbox ? 'No conversations yet.' : error ? 'Inbox unavailable.' : 'Loading conversations…'}</p>}
        </div>
      </aside>
      {mode && inbox ? <NewConversation key={mode} mode={mode} token={token} people={inbox.people}
        cancel={() => setMode(null)} created={async id => { setSelected(id); setMode(null); markRead(id); await refresh(); }} />
        : room ? <Thread key={room.id} room={room} token={token} actor={actor} onSent={refresh} onIncoming={notifyIncoming}
          soundEnabled={soundEnabled} toggleSound={() => { if (!soundEnabled) void prepareAudio(); setSoundEnabled(!soundEnabled); }} />
        : <div className="chat-empty flex min-h-64 flex-col items-center justify-center gap-3 p-6 text-center text-slate-500">
          <MessageSquare size={32} /><p>Select a conversation or start a new one.</p></div>}
    </div>
  </>;
}

function NewConversation({ mode, token, people, cancel, created }: {
  mode: Mode; token: string; people: Person[]; cancel: () => void; created: (id: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const group = mode === 'group';
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  return <form className="chat-new-conversation flex min-h-0 flex-col gap-4 p-5 md:overflow-y-auto" onSubmit={async event => {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const { data, error } = await supabase.rpc('chat_create', { p_token: token, p_members: members, p_name: group ? name.trim() : null });
      if (error) throw error;
      if (mounted.current) await created(data as string);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }}>
    <h2 className="text-lg font-semibold">{group ? 'Create a group' : 'New direct message'}</h2>
    {group && <label className="block text-sm">Group name<input className={field + ' mt-1'} maxLength={80} required value={name} onChange={e => setName(e.target.value)} /></label>}
    <fieldset disabled={busy}><legend className="mb-2 text-sm font-medium">{group ? 'Choose at least two colleagues' : 'Choose a colleague'}</legend>
      <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200">
        {people.map(person => <label className="flex items-center gap-3 border-b border-slate-100 p-3 text-sm" key={person.id}>
          <input type={group ? 'checkbox' : 'radio'} name="members" checked={members.includes(person.id)}
            onChange={e => setMembers(group ? e.target.checked ? [...members, person.id] : members.filter(id => id !== person.id) : [person.id])} />
          {person.name}</label>)}
        {!people.length && <p className="p-3 text-sm">No colleagues available.</p>}
      </div></fieldset>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex gap-2"><button className={primary} disabled={busy || (group ? !name.trim() || members.length < 2 : members.length !== 1)}>
      {group ? 'Create group' : 'Open conversation'}</button><button className={button} type="button" onClick={cancel}>Cancel</button></div>
  </form>;
}

function Thread({ room, token, actor, onSent, onIncoming, soundEnabled, toggleSound }: {
  room: Room;
  token: string;
  actor: string;
  onSent: () => Promise<void>;
  onIncoming: (roomId: string) => void;
  soundEnabled: boolean;
  toggleSound: () => void;
}) {
  const [history, setHistory] = useState<History | null>(null);
  const messages = history?.messages ?? [];
  const [paging, setPaging] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [readError, setReadError] = useState('');
  const [actionError, setActionError] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const readVersion = useRef(0);
  const latestMessageId = useRef<number | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<number | null>(null);
  const read = useCallback(async (before: number | null) => {
    const { data, error } = await supabase.rpc('chat_history', { p_token: token, p_room: room.id, p_before: before });
    if (error) throw error;
    return (data as Message[]).reverse();
  }, [room.id, token]);
  const refresh = useCallback(async () => {
    const version = ++readVersion.current;
    try {
      const batch = await read(null);
      if (version !== readVersion.current) return;
      const newestId = batch.at(-1)?.id ?? null;
      const previousNewestId = latestMessageId.current;
      if (previousNewestId !== null && newestId !== null && newestId > previousNewestId) {
        const incoming = batch.filter(message => message.id > previousNewestId && message.sender !== actor);
        if (incoming.length) {
          setHighlightedMessageId(incoming[incoming.length - 1].id);
          onIncoming(room.id);
        }
      }
      if (newestId !== null) latestMessageId.current = newestId;
      setHistory(previous => {
        const newest = previous?.messages.at(-1);
        if (!previous || !newest || !batch.length || batch[0].id > newest.id) {
          return { messages: batch, more: batch.length === 50 };
        }
        const earlier = previous.messages.filter(m => m.id < batch[0].id);
        return { messages: [...earlier, ...batch], more: previous.more };
      });
      setReadError('');
    } catch (e) { if (version === readVersion.current) setReadError(errorText(e)); }
  }, [actor, onIncoming, read, room.id]);
  useRefresh(refresh);
  const last = messages.at(-1)?.id;
  useEffect(() => {
    if (highlightedMessageId === null) return;
    const timer = setTimeout(() => setHighlightedMessageId(null), 2400);
    return () => clearTimeout(timer);
  }, [highlightedMessageId]);
  useEffect(() => {
    if (follow.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [last]);
  return <section className="chat-thread-pane flex h-[min(68vh,660px)] min-h-80 min-w-0 flex-col">
    <header className="chat-thread-header flex items-center justify-between gap-3 border-b border-slate-200 p-4"><div><h2 className="break-words font-semibold">{room.title}</h2>
      <p className="text-xs text-slate-500">{room.grouped ? 'Group conversation' : 'Direct message'}</p></div>
      <button type="button" className="chat-sound-toggle rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-white" onClick={toggleSound}
        aria-label={soundEnabled ? 'Mute message sounds' : 'Enable message sounds'} aria-pressed={soundEnabled}
        title={soundEnabled ? 'Mute message sounds' : 'Enable message sounds'}>
        {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
      </button></header>
    <div ref={list} className="chat-message-list flex-1 space-y-3 overflow-y-auto p-4" onScroll={e => {
      const el = e.currentTarget; follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    }}>
      {history?.more && <button className={button} disabled={paging} onClick={async () => {
        setPaging(true);
        try {
          const before = messages[0].id;
          const batch = await read(before);
          setHistory(old => old?.messages[0]?.id === before
            ? { messages: [...batch, ...old.messages], more: batch.length === 50 } : old);
          setActionError('');
        } catch (e) { setActionError(errorText(e)); } finally { setPaging(false); }
      }}>Load earlier messages</button>}
      {!messages.length && !readError && <p className="text-sm text-slate-500">{history ? 'Send the first message.' : 'Loading messages…'}</p>}
      {messages.map(m => <article key={m.id} className={`chat-message w-fit max-w-[85%] border px-3 py-2 ${m.sender === actor ? 'chat-message-mine ml-auto border-blue-200 bg-blue-50' : 'chat-message-other border-slate-200 bg-white'} ${m.id === highlightedMessageId ? 'chat-message-new' : ''}`}>
        <div className="mb-1 flex flex-wrap items-center gap-x-3 text-xs text-slate-500"><strong>{m.sender === actor ? 'You' : m.author}</strong>
          <time dateTime={m.sent_at}>{new Date(m.sent_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time></div>
        <p className="whitespace-pre-wrap break-words text-sm">{m.body}</p></article>)}
    </div>
    {(readError || actionError) && <p role="alert" className="px-4 py-2 text-sm text-red-700">{actionError || readError}</p>}
    <form className="chat-composer flex items-end gap-2 border-t border-slate-200 p-3" onSubmit={async e => {
      e.preventDefault();
      if (!text.trim() || sending) return;
      setSending(true); setActionError('');
      try {
        const { error } = await supabase.rpc('chat_send', { p_token: token, p_room: room.id, p_body: text.trim() });
        if (error) throw error;
        setText(''); follow.current = true; await Promise.all([refresh(), onSent()]);
      } catch (e) { setActionError(errorText(e)); } finally { setSending(false); }
    }}>
      <textarea aria-label="Message" placeholder="Write a message…" className={field + ' min-w-0 resize-none'} rows={2} maxLength={4000} value={text}
        disabled={sending} onChange={e => setText(e.target.value)} />
      <button className={primary + ' flex items-center gap-2'} disabled={sending || !text.trim()}><Send size={16} />Send</button>
    </form>
  </section>;
}
