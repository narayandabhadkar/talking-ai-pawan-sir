import React, { useEffect, useState } from 'react';
import {
  Bell,
  Clock,
  Calendar,
  Brain,
  Users,
  Trash2,
  Plus,
  Check,
  Search,
  Download,
  MessageSquare,
} from 'lucide-react';
import type { AppDatabaseState, MemoryItem } from '../types';

interface AssistantHubViewProps {
  state: AppDatabaseState;
  onRefreshState: () => Promise<void>;
  onCreateReminder: (title: string, dateTime: string) => Promise<void>;
  onToggleReminder: (id: string, completed: boolean) => Promise<void>;
  onDeleteReminder: (id: string) => Promise<void>;
  onCreateAlarm: (time: string, label: string) => Promise<void>;
  onToggleAlarm: (id: string) => Promise<void>;
  onDeleteAlarm: (id: string) => Promise<void>;
  onCreateTimer: (seconds: number, label: string) => Promise<void>;
  onDeleteTimer: (id: string) => Promise<void>;
  onCreateEvent: (title: string, dateTime: string, notes: string) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
  onSaveMemory: (category: MemoryItem['category'], key: string, content: string) => Promise<void>;
  onUpdateMemory: (id: string, content: string) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
  onCreateContact: (data: {
    name: string;
    phone: string;
    whatsapp: string;
    email: string;
    relationship: string;
  }) => Promise<void>;
  onDeleteContact: (id: string) => Promise<void>;
  onClearConversations: () => Promise<void>;
}

type HubSection = 'productivity' | 'memory' | 'contacts' | 'history';

export const AssistantHubView: React.FC<AssistantHubViewProps> = ({
  state,
  onCreateReminder,
  onToggleReminder,
  onDeleteReminder,
  onCreateAlarm,
  onToggleAlarm,
  onDeleteAlarm,
  onCreateTimer,
  onDeleteTimer,
  onCreateEvent,
  onDeleteEvent,
  onSaveMemory,
  onUpdateMemory,
  onDeleteMemory,
  onCreateContact,
  onDeleteContact,
  onClearConversations,
}) => {
  const [section, setSection] = useState<HubSection>('productivity');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Forms
  const [remTitle, setRemTitle] = useState('');
  const [remTime, setRemTime] = useState('');
  const [alarmTime, setAlarmTime] = useState('07:00');
  const [alarmLabel, setAlarmLabel] = useState('');
  const [timerMins, setTimerMins] = useState('5');
  const [timerLabel, setTimerLabel] = useState('Focus Timer');
  const [evtTitle, setEvtTitle] = useState('');
  const [evtTime, setEvtTime] = useState('');

  // Memory state
  const [memSearch, setMemSearch] = useState('');
  const [memCat, setMemCat] = useState<MemoryItem['category']>('preference');
  const [memKey, setMemKey] = useState('');
  const [memContent, setMemContent] = useState('');
  const [editingMemId, setEditingMemId] = useState<string | null>(null);
  const [editingMemText, setEditingMemText] = useState('');

  // Contact state
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cWhatsapp, setCWhatsapp] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cRel, setCRel] = useState('');

  // History search
  const [histQuery, setHistQuery] = useState('');

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const formatRemaining = (endsAt: number) => {
    const diffSec = Math.max(0, Math.floor((endsAt - nowMs) / 1000));
    const mins = Math.floor(diffSec / 60);
    const secs = diffSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const exportIcsSchedule = () => {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//PAWAN AI BOSS//Schedule//EN',
      ...state.events.map((e) =>
        [
          'BEGIN:VEVENT',
          `UID:${e.id}@pawanboss.ai`,
          `SUMMARY:${e.title.replace(/\n/g, ' ')}`,
          `DESCRIPTION:${(e.notes || `Scheduled via PAWAN AI BOSS (${e.dateTime})`).replace(/\n/g, ' ')}`,
          'END:VEVENT',
        ].join('\r\n')
      ),
      'END:VCALENDAR',
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pawan-boss-schedule.ics';
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredMemories = state.memories.filter(
    (m) =>
      m.key.toLowerCase().includes(memSearch.toLowerCase()) ||
      m.content.toLowerCase().includes(memSearch.toLowerCase()) ||
      m.category.toLowerCase().includes(memSearch.toLowerCase())
  );

  const filteredHistory = state.conversations.filter((c) =>
    c.text.toLowerCase().includes(histQuery.toLowerCase())
  );

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 pb-28 pt-4 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-white tracking-tight">
            Personal Secretary Hub
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Reminders, alarms, schedule, selective memory, and contacts for Pawan Boss
          </p>
        </div>

        {/* Segmented Controls */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0B1022] border border-white/10 overflow-x-auto">
          {(
            [
              { id: 'productivity', label: 'Schedule & Alarms' },
              { id: 'memory', label: 'Memory' },
              { id: 'contacts', label: 'Contacts' },
              { id: 'history', label: 'History' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                section === tab.id
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {section === 'productivity' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Reminders */}
          <section className="rounded-2xl bg-[#0B1022] border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 text-cyan-400" />
                <h2 className="text-base font-semibold text-white">Reminders</h2>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {state.reminders.filter((r) => !r.completed).length} active
              </span>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!remTitle.trim() || !remTime.trim()) return;
                await onCreateReminder(remTitle, remTime);
                setRemTitle('');
                setRemTime('');
              }}
              className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-2"
            >
              <input
                type="text"
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="Reminder title (e.g. Call client)"
                className="h-11 px-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <input
                type="text"
                value={remTime}
                onChange={(e) => setRemTime(e.target.value)}
                placeholder="Today 6:00 PM"
                className="h-11 px-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 sm:w-40"
              />
              <button
                type="submit"
                aria-label="Add reminder"
                className="h-11 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </form>

            {state.reminders.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No reminders yet. Say "Pawan, shaam 6 baje meeting yaad dilana."
              </p>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {state.reminders.map((rem) => (
                  <li key={rem.id} className="py-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleReminder(rem.id, !rem.completed)}
                      className="flex items-start gap-3 text-left flex-1 min-w-0 min-h-[44px] py-1"
                    >
                      <span
                        className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          rem.completed
                            ? 'bg-cyan-500 border-cyan-400 text-slate-950'
                            : 'border-white/25 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                      <span className="min-w-0">
                        <span
                          className={`block text-sm font-medium truncate ${
                            rem.completed ? 'line-through text-slate-500' : 'text-slate-100'
                          }`}
                        >
                          {rem.title}
                        </span>
                        <span className="block text-xs text-slate-400 mt-0.5">
                          {rem.dateTime}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteReminder(rem.id)}
                      aria-label={`Delete reminder ${rem.title}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-rose-400 hover:bg-white/5 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Alarms & Countdown Timers */}
          <section className="rounded-2xl bg-[#0B1022] border border-white/10 p-5 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-violet-400" />
                <h2 className="text-base font-semibold text-white">Alarms & Timers</h2>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {state.alarms.filter((a) => a.enabled).length} alarms · {state.timers.length} timers
              </span>
            </div>

            {/* Add Alarm */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!alarmTime) return;
                await onCreateAlarm(alarmTime, alarmLabel || 'Pawan Boss Alarm');
                setAlarmLabel('');
              }}
              className="grid grid-cols-1 sm:grid-cols-[auto_1fr_auto] gap-2"
            >
              <input
                type="time"
                value={alarmTime}
                onChange={(e) => setAlarmTime(e.target.value)}
                className="h-11 px-3 rounded-xl bg-[#050711] border border-white/10 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
              />
              <input
                type="text"
                value={alarmLabel}
                onChange={(e) => setAlarmLabel(e.target.value)}
                placeholder="Alarm label (e.g. Morning Vlog)"
                className="h-11 px-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                className="h-11 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                Set Alarm
              </button>
            </form>

            {/* Quick Timer */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const secs = Math.max(10, Math.round(Number(timerMins) * 60));
                await onCreateTimer(secs, timerLabel || 'Timer');
              }}
              className="grid grid-cols-1 sm:grid-cols-[auto_1fr_auto] gap-2"
            >
              <input
                type="number"
                min="1"
                max="360"
                value={timerMins}
                onChange={(e) => setTimerMins(e.target.value)}
                aria-label="Timer minutes"
                className="h-11 w-24 px-3 rounded-xl bg-[#050711] border border-white/10 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
              />
              <input
                type="text"
                value={timerLabel}
                onChange={(e) => setTimerLabel(e.target.value)}
                placeholder="Timer label (minutes)"
                className="h-11 px-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                className="h-11 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                Start Timer
              </button>
            </form>

            {/* Active Timers */}
            {state.timers.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                <div className="text-xs font-medium text-slate-400">Active Countdown Timers</div>
                {state.timers.map((tmr) => (
                  <div
                    key={tmr.id}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#050711] border border-cyan-500/20"
                  >
                    <div>
                      <div className="text-sm font-medium text-white">{tmr.label}</div>
                      <div className="text-xs text-slate-400 font-mono tabular-nums">
                        {formatRemaining(tmr.endsAt)} remaining
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteTimer(tmr.id)}
                      aria-label={`Cancel timer ${tmr.label}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Alarms list */}
            {state.alarms.length === 0 ? (
              <p className="text-sm text-slate-500 py-3 text-center">
                No alarms scheduled.
              </p>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {state.alarms.map((alm) => (
                  <li key={alm.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-base font-mono tabular-nums font-semibold text-white">
                        {alm.time}
                      </div>
                      <div className="text-xs text-slate-400">{alm.label}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleAlarm(alm.id)}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium transition-colors ${
                          alm.enabled
                            ? 'bg-violet-600 text-white'
                            : 'bg-white/10 text-slate-400'
                        }`}
                      >
                        {alm.enabled ? 'On' : 'Off'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAlarm(alm.id)}
                        aria-label={`Delete alarm ${alm.time}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Calendar & Schedule */}
          <section className="lg:col-span-2 rounded-2xl bg-[#0B1022] border border-white/10 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Calendar className="w-4 h-4 text-cyan-400" />
                <h2 className="text-base font-semibold text-white">Schedule & Calendar Events</h2>
              </div>
              {state.events.length > 0 && (
                <button
                  type="button"
                  onClick={exportIcsSchedule}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .ics
                </button>
              )}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!evtTitle.trim() || !evtTime.trim()) return;
                await onCreateEvent(evtTitle, evtTime, '');
                setEvtTitle('');
                setEvtTime('');
              }}
              className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-2"
            >
              <input
                type="text"
                value={evtTitle}
                onChange={(e) => setEvtTitle(e.target.value)}
                placeholder="Meeting or shoot title"
                className="h-11 px-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <input
                type="text"
                value={evtTime}
                onChange={(e) => setEvtTime(e.target.value)}
                placeholder="Tomorrow 10:30 AM"
                className="h-11 px-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 sm:w-52"
              />
              <button
                type="submit"
                className="h-11 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                Add Event
              </button>
            </form>

            {state.events.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">
                No upcoming events scheduled.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {state.events.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-4 rounded-xl bg-[#050711] border border-white/10 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white truncate">{ev.title}</div>
                      <div className="text-xs text-cyan-300 mt-1">{ev.dateTime}</div>
                      {ev.notes && <div className="text-xs text-slate-400 mt-1">{ev.notes}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteEvent(ev.id)}
                      aria-label={`Delete event ${ev.title}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-rose-400 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {section === 'memory' && (
        <div className="rounded-2xl bg-[#0B1022] border border-white/10 p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Brain className="w-4 h-4 text-violet-400" />
              <h2 className="text-base font-semibold text-white">Persistent Owner Memory</h2>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
              <input
                type="text"
                value={memSearch}
                onChange={(e) => setMemSearch(e.target.value)}
                placeholder="Search memories..."
                className="w-full h-11 pl-9 pr-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!memKey.trim() || !memContent.trim()) return;
              await onSaveMemory(memCat, memKey, memContent);
              setMemKey('');
              setMemContent('');
            }}
            className="grid grid-cols-1 sm:grid-cols-[auto_200px_1fr_auto] gap-2"
          >
            <select
              value={memCat}
              onChange={(e) => setMemCat(e.target.value as MemoryItem['category'])}
              className="h-11 px-3 rounded-xl bg-[#050711] border border-white/10 text-sm text-white focus:outline-none focus:border-cyan-400"
            >
              <option value="preference">Preference</option>
              <option value="project">Project</option>
              <option value="routine">Routine</option>
              <option value="contact">Contact Note</option>
              <option value="fact">Personal Fact</option>
            </select>
            <input
              type="text"
              value={memKey}
              onChange={(e) => setMemKey(e.target.value)}
              placeholder="Memory key"
              className="h-11 px-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <input
              type="text"
              value={memContent}
              onChange={(e) => setMemContent(e.target.value)}
              placeholder="Detail Pawan should remember..."
              className="h-11 px-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              className="h-11 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              Save Memory
            </button>
          </form>

          <ul className="divide-y divide-white/[0.06]">
            {filteredMemories.map((mem) => (
              <li key={mem.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span className="capitalize text-cyan-300 font-medium">{mem.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-200">{mem.key}</span>
                  </div>
                  {editingMemId === mem.id ? (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={editingMemText}
                        onChange={(e) => setEditingMemText(e.target.value)}
                        className="flex-1 h-10 px-3 rounded-lg bg-[#050711] border border-cyan-400/50 text-sm text-white"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await onUpdateMemory(mem.id, editingMemText);
                          setEditingMemId(null);
                        }}
                        className="h-10 px-3 rounded-lg bg-cyan-600 text-white text-xs font-semibold"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-300">{mem.content}</p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMemId(mem.id);
                      setEditingMemText(mem.content);
                    }}
                    className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/5"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(mem.id)}
                    aria-label={`Delete memory ${mem.key}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {section === 'contacts' && (
        <div className="rounded-2xl bg-[#0B1022] border border-white/10 p-5 space-y-5">
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-cyan-400" />
            <div>
              <h2 className="text-base font-semibold text-white">Contacts Directory</h2>
              <p className="text-xs text-slate-400">
                Save trusted numbers and emails so Pawan resolves WhatsApp, Call, and Email voice commands accurately.
              </p>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!cName.trim()) return;
              await onCreateContact({
                name: cName,
                phone: cPhone,
                whatsapp: cWhatsapp || cPhone,
                email: cEmail,
                relationship: cRel,
              });
              setCName('');
              setCPhone('');
              setCWhatsapp('');
              setCEmail('');
              setCRel('');
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2"
          >
            <input
              type="text"
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              placeholder="Name *"
              className="h-11 px-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500"
            />
            <input
              type="tel"
              value={cPhone}
              onChange={(e) => setCPhone(e.target.value)}
              placeholder="Phone (+91...)"
              className="h-11 px-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500"
            />
            <input
              type="email"
              value={cEmail}
              onChange={(e) => setCEmail(e.target.value)}
              placeholder="Email address"
              className="h-11 px-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500"
            />
            <input
              type="text"
              value={cRel}
              onChange={(e) => setCRel(e.target.value)}
              placeholder="Tag (Family, Editor)"
              className="h-11 px-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500"
            />
            <button
              type="submit"
              className="h-11 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors"
            >
              Add Contact
            </button>
          </form>

          {state.contacts.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">
              No contacts added yet. Add contacts here to enable one-tap WhatsApp, Dialer, and Email actions.
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {state.contacts.map((c) => (
                <li key={c.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white">
                      {c.name}
                      {c.relationship && (
                        <span className="text-xs text-slate-400 font-normal"> · {c.relationship}</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 font-mono mt-0.5 truncate">
                      {[c.phone, c.email].filter(Boolean).join(' · ') || 'No number or email'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteContact(c.id)}
                    aria-label={`Delete contact ${c.name}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {section === 'history' && (
        <div className="rounded-2xl bg-[#0B1022] border border-white/10 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <MessageSquare className="w-4 h-4 text-cyan-400" />
              <h2 className="text-base font-semibold text-white">Searchable Conversation History</h2>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                <input
                  type="text"
                  value={histQuery}
                  onChange={(e) => setHistQuery(e.target.value)}
                  placeholder="Search transcripts..."
                  className="w-full h-11 pl-9 pr-3.5 rounded-xl bg-[#050711] border border-white/10 text-sm text-white placeholder:text-slate-500"
                />
              </div>
              {state.conversations.length > 0 && (
                <button
                  type="button"
                  onClick={onClearConversations}
                  className="h-11 px-3.5 rounded-xl bg-white/5 hover:bg-rose-500/20 text-xs font-medium text-slate-300 hover:text-rose-200 transition-colors whitespace-nowrap"
                >
                  Clear All
                </button>
              )}
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No conversation transcripts recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {filteredHistory.map((item) => (
                <li key={item.id} className="py-3 space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span className={item.role === 'pawan' ? 'text-cyan-300 font-medium' : 'text-violet-300 font-medium'}>
                      {item.role === 'pawan' ? 'Pawan' : 'Pawan Boss'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(item.timestamp).toLocaleString()}
                    </span>
                    {item.toolUsed && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-300">Tool: {item.toolUsed}</span>
                      </>
                    )}
                  </div>
                  <p className="text-sm text-slate-200">{item.text}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
