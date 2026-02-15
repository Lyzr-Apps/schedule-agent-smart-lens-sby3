'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { FiCalendar, FiMessageSquare, FiSettings, FiGrid, FiSend, FiClock, FiUsers, FiAlertTriangle, FiCheckCircle, FiChevronRight, FiPlus, FiBell, FiRefreshCw } from 'react-icons/fi'

// ──────────────────────────────────────────────────────
// Constants
// ──────────────────────────────────────────────────────
const CALENDAR_ORCHESTRATOR_ID = '69922408cfecfd518fb693d6'

// ──────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────
interface ScheduleEvent {
  event_id: string
  title: string
  start_time: string
  end_time: string
  priority: string
  has_conflict: boolean
  attendees: string[]
}

interface Conflict {
  event1_title: string
  event2_title: string
  resolution: string
  status: string
}

interface Reminder {
  event_title: string
  reminder_time: string
}

interface FreeSlot {
  start_time: string
  end_time: string
  duration_minutes: number
}

interface OrchestratorResponse {
  organized_schedule?: ScheduleEvent[]
  conflicts?: Conflict[]
  reminders?: Reminder[]
  free_slots?: FreeSlot[]
  recommendations?: string[]
  summary?: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  parsedData?: OrchestratorResponse | null
}

// ──────────────────────────────────────────────────────
// Sample Data
// ──────────────────────────────────────────────────────
const SAMPLE_DATA: OrchestratorResponse = {
  organized_schedule: [
    { event_id: 'evt_001', title: 'Sprint Planning', start_time: '2026-02-16T09:00:00', end_time: '2026-02-16T10:00:00', priority: 'critical', has_conflict: false, attendees: ['Sarah Chen', 'Marcus Johnson', 'Priya Patel'] },
    { event_id: 'evt_002', title: 'Client Demo - Acme Corp', start_time: '2026-02-16T10:30:00', end_time: '2026-02-16T11:30:00', priority: 'high', has_conflict: true, attendees: ['David Kim', 'Lisa Wong'] },
    { event_id: 'evt_003', title: 'Design Review', start_time: '2026-02-16T11:00:00', end_time: '2026-02-16T12:00:00', priority: 'high', has_conflict: true, attendees: ['Alex Rivera'] },
    { event_id: 'evt_004', title: 'Lunch with Engineering', start_time: '2026-02-16T12:30:00', end_time: '2026-02-16T13:30:00', priority: 'medium', has_conflict: false, attendees: ['Team'] },
    { event_id: 'evt_005', title: 'Code Review Session', start_time: '2026-02-16T14:00:00', end_time: '2026-02-16T15:00:00', priority: 'medium', has_conflict: false, attendees: ['Marcus Johnson'] },
    { event_id: 'evt_006', title: 'Weekly Standup Notes', start_time: '2026-02-16T15:30:00', end_time: '2026-02-16T16:00:00', priority: 'low', has_conflict: false, attendees: [] },
  ],
  conflicts: [
    { event1_title: 'Client Demo - Acme Corp', event2_title: 'Design Review', resolution: 'Reschedule Design Review to 2:00 PM since the client demo is external-facing and higher priority.', status: 'pending' },
  ],
  reminders: [
    { event_title: 'Sprint Planning', reminder_time: '15 minutes before' },
    { event_title: 'Client Demo - Acme Corp', reminder_time: '30 minutes before' },
    { event_title: 'Code Review Session', reminder_time: '10 minutes before' },
  ],
  free_slots: [
    { start_time: '2026-02-16T08:00:00', end_time: '2026-02-16T09:00:00', duration_minutes: 60 },
    { start_time: '2026-02-16T13:30:00', end_time: '2026-02-16T14:00:00', duration_minutes: 30 },
    { start_time: '2026-02-16T16:00:00', end_time: '2026-02-16T18:00:00', duration_minutes: 120 },
  ],
  recommendations: [
    'Move the Design Review to 2:00 PM to resolve the overlap with the Client Demo.',
    'Consider blocking 4:00-5:00 PM for focused deep work since it is your longest free slot.',
    'Add a buffer of 15 minutes between back-to-back meetings for context switching.',
    'The Acme Corp demo is your highest-stakes meeting today -- prepare materials before 10:00 AM.',
  ],
  summary: 'You have 6 events scheduled today with 1 conflict detected between the Client Demo and Design Review. There are 3 free slots totaling 3.5 hours of available time. Sprint Planning and the Client Demo are your highest-priority items.',
}

const SAMPLE_MESSAGES: ChatMessage[] = [
  { id: 'sample_1', role: 'user', content: 'Organize my calendar for this week', timestamp: '9:00 AM' },
  { id: 'sample_2', role: 'assistant', content: 'I have analyzed your calendar and organized your schedule. You have 6 events today with 1 conflict detected between the Client Demo and Design Review. I have prioritized your events and identified 3 free slots. Check the dashboard for the full breakdown.', timestamp: '9:01 AM', parsedData: SAMPLE_DATA },
]

// ──────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────
function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

function priorityColor(priority: string): string {
  const p = priority?.toLowerCase() ?? ''
  if (p === 'critical') return 'bg-red-500 text-white'
  if (p === 'high') return 'bg-orange-500 text-white'
  if (p === 'medium') return 'bg-yellow-500 text-yellow-950'
  if (p === 'low') return 'bg-emerald-500 text-white'
  return 'bg-muted text-muted-foreground'
}

function priorityBorder(priority: string): string {
  const p = priority?.toLowerCase() ?? ''
  if (p === 'critical') return 'border-l-red-500'
  if (p === 'high') return 'border-l-orange-500'
  if (p === 'medium') return 'border-l-yellow-500'
  if (p === 'low') return 'border-l-emerald-500'
  return 'border-l-muted'
}

function formatTime(datetime: string): string {
  if (!datetime) return ''
  try {
    const d = new Date(datetime)
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
  } catch {
    return datetime
  }
}

function formatTimeRange(start: string, end: string): string {
  return `${formatTime(start)} - ${formatTime(end)}`
}

function parseAgentResponse(result: Record<string, unknown> | undefined): OrchestratorResponse | null {
  if (!result) return null

  const rawResult = result as Record<string, unknown>

  // Case 1: result is directly the structured response
  if (rawResult?.organized_schedule || rawResult?.conflicts || rawResult?.summary) {
    return rawResult as unknown as OrchestratorResponse
  }
  // Case 2: result has a nested "result" property (double-wrapped)
  const nested = rawResult?.result as Record<string, unknown> | undefined
  if (nested && (nested.organized_schedule || nested.conflicts || nested.summary)) {
    return nested as unknown as OrchestratorResponse
  }
  // Case 3: result is a string that needs parsing
  if (typeof rawResult === 'string') {
    try {
      const jsonParsed = JSON.parse(rawResult)
      if (jsonParsed?.organized_schedule) return jsonParsed
      if (jsonParsed?.result) return jsonParsed.result
    } catch { /* not JSON */ }
  }
  if (typeof rawResult?.result === 'string') {
    try {
      const jsonParsed = JSON.parse(rawResult.result as string)
      if (jsonParsed?.organized_schedule) return jsonParsed
    } catch { /* not JSON */ }
  }
  return null
}

function sortByPriority(events: ScheduleEvent[]): ScheduleEvent[] {
  const order: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 }
  return [...events].sort((a, b) => {
    const pa = order[a.priority?.toLowerCase() ?? ''] ?? 4
    const pb = order[b.priority?.toLowerCase() ?? ''] ?? 4
    if (pa !== pb) return pa - pb
    return (a.start_time ?? '').localeCompare(b.start_time ?? '')
  })
}

// Generate time slots for 8am-6pm
const TIME_SLOTS = Array.from({ length: 11 }, (_, i) => {
  const hour = i + 8
  const h12 = hour > 12 ? hour - 12 : hour
  const ampm = hour >= 12 ? 'PM' : 'AM'
  return { hour, label: `${h12}:00 ${ampm}` }
})

function getEventTop(startTime: string): number {
  try {
    const d = new Date(startTime)
    const h = d.getHours()
    const m = d.getMinutes()
    return ((h - 8) * 60 + m)
  } catch { return 0 }
}

function getEventHeight(startTime: string, endTime: string): number {
  try {
    const s = new Date(startTime)
    const e = new Date(endTime)
    return (e.getTime() - s.getTime()) / 60000
  } catch { return 60 }
}

// ──────────────────────────────────────────────────────
// Sub-Components
// ──────────────────────────────────────────────────────

function SidebarNav({ activeView, onNavigate }: { activeView: string; onNavigate: (v: string) => void }) {
  const items = [
    { id: 'dashboard', label: 'Dashboard', icon: FiGrid },
    { id: 'calendar', label: 'Calendar', icon: FiCalendar },
    { id: 'chat', label: 'Chat', icon: FiMessageSquare },
    { id: 'settings', label: 'Settings', icon: FiSettings },
  ]

  return (
    <div className="w-[220px] h-screen fixed left-0 top-0 bg-card border-r border-border flex flex-col z-30">
      <div className="p-6 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center">
          <FiCalendar className="w-5 h-5 text-primary-foreground" />
        </div>
        <span className="font-semibold text-base tracking-tight text-foreground">CalendarPilot</span>
      </div>
      <Separator />
      <nav className="flex-1 p-4 space-y-1">
        {items.map((item) => {
          const Icon = item.icon
          const isActive = activeView === item.id
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={cn(
                "w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200",
                isActive ? "bg-primary text-primary-foreground shadow-md" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          )
        })}
      </nav>
      <div className="p-4 border-t border-border">
        <div className="glass-card rounded-xl p-3 text-center">
          <p className="text-xs text-muted-foreground">Powered by</p>
          <p className="text-xs font-semibold text-primary">Calendar Orchestrator</p>
        </div>
      </div>
    </div>
  )
}

function HeaderBar({ showSample, onToggleSample }: { showSample: boolean; onToggleSample: () => void }) {
  const [currentDate, setCurrentDate] = useState('')
  useEffect(() => {
    setCurrentDate(new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }))
  }, [])

  return (
    <div className="h-16 border-b border-border bg-card/80 backdrop-blur-md flex items-center justify-between px-6 sticky top-0 z-20">
      <div className="flex items-center gap-4">
        <h1 className="text-lg font-semibold tracking-tight text-foreground">CalendarPilot</h1>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-medium">
          <FiCheckCircle className="w-3.5 h-3.5" />
          <span>Connected</span>
        </div>
      </div>
      <div className="flex items-center gap-6">
        <span className="text-sm text-muted-foreground">{currentDate}</span>
        <div className="flex items-center gap-2">
          <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer">Sample Data</Label>
          <Switch id="sample-toggle" checked={showSample} onCheckedChange={onToggleSample} />
        </div>
      </div>
    </div>
  )
}

function ConflictBanner({ conflicts, onResolve }: { conflicts: Conflict[]; onResolve: (c: Conflict) => void }) {
  if (!Array.isArray(conflicts) || conflicts.length === 0) return null
  return (
    <div className="space-y-3 mb-6">
      {conflicts.map((conflict, idx) => (
        <div key={idx} className="glass-card rounded-xl p-4 border border-orange-200 bg-orange-50/60">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 w-8 h-8 rounded-lg bg-orange-100 flex items-center justify-center flex-shrink-0">
              <FiAlertTriangle className="w-4 h-4 text-orange-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-orange-900">Conflict Detected</p>
              <p className="text-xs text-orange-700 mt-0.5">
                <span className="font-medium">{conflict.event1_title ?? 'Event 1'}</span>{' '}overlaps with{' '}
                <span className="font-medium">{conflict.event2_title ?? 'Event 2'}</span>
              </p>
              {conflict.resolution && (
                <p className="text-xs text-orange-600 mt-1">{conflict.resolution}</p>
              )}
            </div>
            <Button size="sm" variant="outline" className="text-xs border-orange-300 text-orange-700 hover:bg-orange-100" onClick={() => onResolve(conflict)}>
              Resolve
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}

function EventCard({ event }: { event: ScheduleEvent }) {
  const attendees = Array.isArray(event?.attendees) ? event.attendees : []
  return (
    <div className={cn("glass-card rounded-xl p-4 border-l-4 transition-all duration-200 hover:shadow-md", priorityBorder(event.priority))}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h4 className="text-sm font-semibold tracking-tight truncate">{event.title ?? 'Untitled'}</h4>
            {event.has_conflict && <FiAlertTriangle className="w-3.5 h-3.5 text-orange-500 flex-shrink-0" />}
          </div>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <FiClock className="w-3 h-3" />
              {formatTimeRange(event.start_time, event.end_time)}
            </span>
            {attendees.length > 0 && (
              <span className="flex items-center gap-1">
                <FiUsers className="w-3 h-3" />
                {attendees.length}
              </span>
            )}
          </div>
        </div>
        <Badge className={cn("text-[10px] px-2 py-0.5 font-medium", priorityColor(event.priority))}>
          {event.priority ?? 'none'}
        </Badge>
      </div>
    </div>
  )
}

function CalendarTimelineView({ events }: { events: ScheduleEvent[] }) {
  const safeEvents = Array.isArray(events) ? events : []
  return (
    <div className="relative" style={{ height: `${11 * 60}px` }}>
      {TIME_SLOTS.map((slot) => (
        <div key={slot.hour} className="absolute w-full flex" style={{ top: `${(slot.hour - 8) * 60}px`, height: '60px' }}>
          <span className="w-16 text-[10px] text-muted-foreground flex-shrink-0 pt-0.5">{slot.label}</span>
          <div className="flex-1 border-t border-border/50" />
        </div>
      ))}
      {safeEvents.map((event) => {
        const top = getEventTop(event.start_time)
        const height = Math.max(getEventHeight(event.start_time, event.end_time), 30)
        const p = event.priority?.toLowerCase() ?? ''
        const colorMap: Record<string, string> = {
          critical: 'bg-red-100 border-red-400 text-red-900',
          high: 'bg-orange-100 border-orange-400 text-orange-900',
          medium: 'bg-yellow-100 border-yellow-400 text-yellow-900',
          low: 'bg-emerald-100 border-emerald-400 text-emerald-900',
        }
        const colors = colorMap[p] ?? 'bg-muted border-border text-foreground'
        return (
          <div
            key={event.event_id}
            className={cn("absolute left-16 right-2 rounded-lg border-l-[3px] px-3 py-1.5 overflow-hidden text-xs", colors)}
            style={{ top: `${top}px`, height: `${height}px` }}
          >
            <p className="font-semibold truncate">{event.title ?? 'Untitled'}</p>
            <p className="opacity-70 truncate">{formatTimeRange(event.start_time, event.end_time)}</p>
          </div>
        )
      })}
    </div>
  )
}

function FreeSlotsSection({ slots }: { slots: FreeSlot[] }) {
  const safeSlots = Array.isArray(slots) ? slots : []
  if (safeSlots.length === 0) return null
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold tracking-tight flex items-center gap-2">
        <FiClock className="w-4 h-4 text-primary" />
        Free Slots
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {safeSlots.map((slot, idx) => (
          <div key={idx} className="glass-card rounded-xl p-3 text-center border border-emerald-200/50 bg-emerald-50/40">
            <p className="text-xs font-medium text-emerald-800">{formatTimeRange(slot.start_time, slot.end_time)}</p>
            <p className="text-[10px] text-emerald-600 mt-0.5">{slot.duration_minutes ?? 0} min available</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function RecommendationsSection({ recommendations }: { recommendations: string[] }) {
  const safe = Array.isArray(recommendations) ? recommendations : []
  if (safe.length === 0) return null
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold tracking-tight flex items-center gap-2">
        <FiCheckCircle className="w-4 h-4 text-primary" />
        AI Recommendations
      </h3>
      <div className="space-y-2">
        {safe.map((rec, idx) => (
          <div key={idx} className="glass-card rounded-xl p-3 flex items-start gap-3">
            <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
              <FiChevronRight className="w-3 h-3 text-primary" />
            </div>
            <p className="text-xs leading-relaxed text-foreground">{rec}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function RemindersSection({ reminders }: { reminders: Reminder[] }) {
  const safe = Array.isArray(reminders) ? reminders : []
  if (safe.length === 0) return null
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold tracking-tight flex items-center gap-2">
        <FiBell className="w-4 h-4 text-primary" />
        Reminders
      </h3>
      <div className="space-y-2">
        {safe.map((rem, idx) => (
          <div key={idx} className="glass-card rounded-xl p-3 flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
              <FiBell className="w-3.5 h-3.5 text-accent" />
            </div>
            <div>
              <p className="text-xs font-medium">{rem.event_title ?? 'Event'}</p>
              <p className="text-[10px] text-muted-foreground">{rem.reminder_time ?? ''}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function ChatPanel({
  messages,
  input,
  isLoading,
  onInputChange,
  onSend,
  onQuickAction,
}: {
  messages: ChatMessage[]
  input: string
  isLoading: boolean
  onInputChange: (v: string) => void
  onSend: () => void
  onQuickAction: (msg: string) => void
}) {
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  const quickActions = [
    'Organize my week',
    'Show conflicts',
    'Find free time tomorrow',
  ]

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-border">
        <h3 className="text-sm font-semibold tracking-tight flex items-center gap-2">
          <FiMessageSquare className="w-4 h-4 text-primary" />
          AI Assistant
        </h3>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 && !isLoading && (
          <div className="flex flex-col items-center justify-center h-full text-center py-12">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
              <FiMessageSquare className="w-7 h-7 text-primary" />
            </div>
            <p className="text-sm font-medium text-foreground mb-1">Start a Conversation</p>
            <p className="text-xs text-muted-foreground max-w-[220px] leading-relaxed">Ask me to organize your calendar, resolve conflicts, or find free time.</p>
          </div>
        )}
        {messages.map((msg) => (
          <div key={msg.id} className={cn("flex", msg.role === 'user' ? 'justify-end' : 'justify-start')}>
            <div className={cn("max-w-[85%] rounded-2xl px-4 py-3", msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'glass-card border border-border')}>
              <div className="text-sm leading-relaxed">
                {msg.role === 'assistant' ? renderMarkdown(msg.content) : msg.content}
              </div>
              <p className={cn("text-[10px] mt-1.5", msg.role === 'user' ? 'text-primary-foreground/60' : 'text-muted-foreground')}>
                {msg.timestamp}
              </p>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="glass-card border border-border rounded-2xl px-4 py-3 max-w-[85%]">
              <div className="flex items-center gap-2">
                <FiRefreshCw className="w-3.5 h-3.5 text-primary animate-spin" />
                <span className="text-xs text-muted-foreground">Analyzing schedule...</span>
              </div>
              <div className="space-y-2 mt-3">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
                <Skeleton className="h-3 w-3/5" />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="p-4 border-t border-border space-y-3">
        <div className="flex gap-2 flex-wrap">
          {quickActions.map((action) => (
            <button
              key={action}
              onClick={() => onQuickAction(action)}
              disabled={isLoading}
              className="text-[11px] font-medium px-3 py-1.5 rounded-full border border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors disabled:opacity-50"
            >
              {action}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <Input
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSend() } }}
            placeholder="Ask about your calendar..."
            disabled={isLoading}
            className="flex-1 text-sm bg-card"
          />
          <Button size="icon" onClick={onSend} disabled={isLoading || !input.trim()} className="bg-primary hover:bg-primary/90 flex-shrink-0">
            <FiSend className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}

function SettingsView() {
  const [reminderTime, setReminderTime] = useState('15')
  const [priorityRules, setPriorityRules] = useState({
    externalMeetings: true,
    oneOnOnes: true,
    focusTime: false,
  })
  const [calendars, setCalendars] = useState({
    work: true,
    personal: true,
    holidays: false,
  })

  return (
    <div className="max-w-2xl mx-auto space-y-6 p-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight mb-1">Settings</h2>
        <p className="text-sm text-muted-foreground">Configure how CalendarPilot manages your schedule.</p>
      </div>

      <Card className="glass-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <FiAlertTriangle className="w-4 h-4 text-primary" />
            Priority Rules
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-sm font-medium">Prioritize external meetings</Label>
              <p className="text-xs text-muted-foreground">Client and partner meetings get higher priority</p>
            </div>
            <Switch checked={priorityRules.externalMeetings} onCheckedChange={(v) => setPriorityRules(prev => ({ ...prev, externalMeetings: v }))} />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-sm font-medium">Prioritize 1:1s with reports</Label>
              <p className="text-xs text-muted-foreground">Direct report meetings marked as high priority</p>
            </div>
            <Switch checked={priorityRules.oneOnOnes} onCheckedChange={(v) => setPriorityRules(prev => ({ ...prev, oneOnOnes: v }))} />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-sm font-medium">Protect focus time blocks</Label>
              <p className="text-xs text-muted-foreground">Prevent scheduling over focus time</p>
            </div>
            <Switch checked={priorityRules.focusTime} onCheckedChange={(v) => setPriorityRules(prev => ({ ...prev, focusTime: v }))} />
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <FiBell className="w-4 h-4 text-primary" />
            Reminder Preferences
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium">Default reminder time</Label>
            <Select value={reminderTime} onValueChange={setReminderTime}>
              <SelectTrigger className="w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="5">5 minutes before</SelectItem>
                <SelectItem value="10">10 minutes before</SelectItem>
                <SelectItem value="15">15 minutes before</SelectItem>
                <SelectItem value="30">30 minutes before</SelectItem>
                <SelectItem value="60">1 hour before</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <FiCalendar className="w-4 h-4 text-primary" />
            Calendar Selection
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <Checkbox id="cal-work" checked={calendars.work} onCheckedChange={(v) => setCalendars(prev => ({ ...prev, work: !!v }))} />
            <Label htmlFor="cal-work" className="text-sm font-medium cursor-pointer">Work Calendar</Label>
          </div>
          <div className="flex items-center gap-3">
            <Checkbox id="cal-personal" checked={calendars.personal} onCheckedChange={(v) => setCalendars(prev => ({ ...prev, personal: !!v }))} />
            <Label htmlFor="cal-personal" className="text-sm font-medium cursor-pointer">Personal Calendar</Label>
          </div>
          <div className="flex items-center gap-3">
            <Checkbox id="cal-holidays" checked={calendars.holidays} onCheckedChange={(v) => setCalendars(prev => ({ ...prev, holidays: !!v }))} />
            <Label htmlFor="cal-holidays" className="text-sm font-medium cursor-pointer">Holidays</Label>
          </div>
        </CardContent>
      </Card>

      <Card className="glass-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <FiCheckCircle className="w-4 h-4 text-primary" />
            Agent Status
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3">
            <div className="w-2 h-2 rounded-full bg-emerald-500" />
            <div>
              <p className="text-sm font-medium">Calendar Orchestrator</p>
              <p className="text-xs text-muted-foreground">Coordinates scheduling, conflict resolution, and reminders</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ──────────────────────────────────────────────────────
// Main Page
// ──────────────────────────────────────────────────────
export default function Page() {
  const [activeView, setActiveView] = useState('dashboard')
  const [viewMode, setViewMode] = useState<'list' | 'timeline'>('list')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [schedule, setSchedule] = useState<OrchestratorResponse | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [chatInput, setChatInput] = useState('')
  const [showSample, setShowSample] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState('')
  const sessionIdRef = useRef('')

  useEffect(() => {
    sessionIdRef.current = Date.now().toString(36) + Math.random().toString(36).slice(2)
  }, [])

  const displayData = showSample ? SAMPLE_DATA : schedule
  const displayMessages = showSample ? SAMPLE_MESSAGES : messages

  const events = Array.isArray(displayData?.organized_schedule) ? displayData.organized_schedule : []
  const conflicts = Array.isArray(displayData?.conflicts) ? displayData.conflicts : []
  const reminders = Array.isArray(displayData?.reminders) ? displayData.reminders : []
  const freeSlots = Array.isArray(displayData?.free_slots) ? displayData.free_slots : []
  const recommendations = Array.isArray(displayData?.recommendations) ? displayData.recommendations : []
  const summary = displayData?.summary ?? ''

  const sendMessage = useCallback(async (messageText: string) => {
    if (!messageText.trim() || isLoading) return

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: messageText.trim(),
      timestamp: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
    }

    setMessages(prev => [...prev, userMsg])
    setChatInput('')
    setIsLoading(true)
    setActiveAgentId(CALENDAR_ORCHESTRATOR_ID)
    setStatusMessage('')

    try {
      const result = await callAIAgent(messageText.trim(), CALENDAR_ORCHESTRATOR_ID, {
        session_id: sessionIdRef.current,
      })

      if (result.success) {
        const rawResult = result.response?.result
        const parsed = parseAgentResponse(rawResult as Record<string, unknown> | undefined)

        // Extract text message
        const textMessage = result.response?.message ??
          (rawResult as Record<string, unknown> | undefined)?.summary as string ??
          (typeof rawResult === 'string' ? rawResult : '') ??
          (rawResult as Record<string, unknown> | undefined)?.text as string ??
          ''

        const displayText = parsed?.summary ?? textMessage ?? 'Schedule analysis complete. Check the dashboard for details.'

        const assistantMsg: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: typeof displayText === 'string' ? displayText : 'Schedule updated.',
          timestamp: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
          parsedData: parsed,
        }
        setMessages(prev => [...prev, assistantMsg])

        if (parsed) {
          setSchedule(parsed)
          setStatusMessage('Schedule updated successfully')
        }
      } else {
        const errMsg: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: `I encountered an issue: ${result.error ?? 'Unknown error'}. Please try again.`,
          timestamp: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
        }
        setMessages(prev => [...prev, errMsg])
        setStatusMessage('Request failed. Please try again.')
      }
    } catch (err) {
      const errMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'A network error occurred. Please check your connection and try again.',
        timestamp: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
      }
      setMessages(prev => [...prev, errMsg])
    } finally {
      setIsLoading(false)
      setActiveAgentId(null)
    }
  }, [isLoading])

  const handleOrganize = useCallback(() => {
    if (showSample) return
    sendMessage('Organize my calendar for this week')
  }, [showSample, sendMessage])

  const handleResolveConflict = useCallback((conflict: Conflict) => {
    if (showSample) return
    sendMessage(`Resolve the conflict between "${conflict.event1_title ?? 'Event 1'}" and "${conflict.event2_title ?? 'Event 2'}": ${conflict.resolution ?? ''}`)
  }, [showSample, sendMessage])

  const handleNavigate = useCallback((view: string) => {
    if (view === 'chat') {
      setActiveView('dashboard')
    } else {
      setActiveView(view)
    }
  }, [])

  // ── Render ────────────────────────────────────────
  return (
    <div className="flex h-screen gradient-bg overflow-hidden">
      <SidebarNav activeView={activeView} onNavigate={handleNavigate} />

      <div className="flex-1 ml-[220px] flex flex-col h-screen">
        <HeaderBar showSample={showSample} onToggleSample={() => setShowSample(prev => !prev)} />

        {activeView === 'settings' ? (
          <ScrollArea className="flex-1">
            <SettingsView />
          </ScrollArea>
        ) : activeView === 'calendar' ? (
          <ScrollArea className="flex-1">
            <div className="p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-semibold tracking-tight">Calendar View</h2>
              </div>
              {events.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
                    <FiCalendar className="w-8 h-8 text-primary" />
                  </div>
                  <p className="text-sm font-medium mb-1">No events to display</p>
                  <p className="text-xs text-muted-foreground max-w-[260px]">Click "Organize My Calendar" on the dashboard to load your schedule.</p>
                </div>
              ) : (
                <div className="glass-card rounded-xl p-4 border border-border">
                  <CalendarTimelineView events={events} />
                </div>
              )}
            </div>
          </ScrollArea>
        ) : (
          /* Dashboard View */
          <div className="flex-1 flex overflow-hidden">
            {/* Left Content - 60% */}
            <div className="flex-[3] min-w-0 overflow-hidden flex flex-col">
              <ScrollArea className="flex-1">
                <div className="p-6 space-y-6">
                  {/* Status Message */}
                  {statusMessage && (
                    <div className="flex items-center gap-2 text-xs text-primary">
                      <FiCheckCircle className="w-3.5 h-3.5" />
                      <span>{statusMessage}</span>
                    </div>
                  )}

                  {/* Conflict Banner */}
                  <ConflictBanner conflicts={conflicts} onResolve={handleResolveConflict} />

                  {/* Summary */}
                  {summary && (
                    <Card className="glass-card border border-primary/20 bg-primary/5">
                      <CardContent className="p-4">
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                            <FiGrid className="w-4 h-4 text-primary" />
                          </div>
                          <div className="flex-1">
                            <p className="text-xs font-semibold text-primary mb-1">Today's Summary</p>
                            <p className="text-sm leading-relaxed text-foreground">{summary}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* Organize CTA or event count header */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <h2 className="text-lg font-semibold tracking-tight">Schedule</h2>
                      {events.length > 0 && (
                        <Badge variant="secondary" className="text-xs">{events.length} events</Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {events.length > 0 && (
                        <div className="flex rounded-lg border border-border overflow-hidden">
                          <button
                            onClick={() => setViewMode('list')}
                            className={cn("px-3 py-1.5 text-xs font-medium transition-colors", viewMode === 'list' ? 'bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:text-foreground')}
                          >
                            List
                          </button>
                          <button
                            onClick={() => setViewMode('timeline')}
                            className={cn("px-3 py-1.5 text-xs font-medium transition-colors", viewMode === 'timeline' ? 'bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:text-foreground')}
                          >
                            Timeline
                          </button>
                        </div>
                      )}
                      <Button onClick={handleOrganize} disabled={isLoading || showSample} className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-md text-sm gap-2">
                        {isLoading && activeAgentId === CALENDAR_ORCHESTRATOR_ID ? (
                          <>
                            <FiRefreshCw className="w-4 h-4 animate-spin" />
                            Analyzing...
                          </>
                        ) : (
                          <>
                            <FiCalendar className="w-4 h-4" />
                            Organize My Calendar
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  {/* Events Section */}
                  {events.length === 0 && !isLoading ? (
                    <div className="flex flex-col items-center justify-center py-16 text-center">
                      <div className="w-20 h-20 rounded-2xl bg-primary/10 flex items-center justify-center mb-5">
                        <FiCalendar className="w-10 h-10 text-primary/60" />
                      </div>
                      <p className="text-sm font-semibold text-foreground mb-1">No events loaded</p>
                      <p className="text-xs text-muted-foreground max-w-[300px] leading-relaxed">Click "Organize My Calendar" to analyze and prioritize your upcoming events.</p>
                    </div>
                  ) : isLoading && events.length === 0 ? (
                    <div className="space-y-3">
                      {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="glass-card rounded-xl p-4 border-l-4 border-l-muted">
                          <div className="space-y-2">
                            <Skeleton className="h-4 w-2/5" />
                            <Skeleton className="h-3 w-3/5" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : viewMode === 'timeline' ? (
                    <div className="glass-card rounded-xl p-4 border border-border">
                      <CalendarTimelineView events={events} />
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {sortByPriority(events).map((event) => (
                        <EventCard key={event.event_id ?? event.title} event={event} />
                      ))}
                    </div>
                  )}

                  {/* Free Slots */}
                  <FreeSlotsSection slots={freeSlots} />

                  {/* Reminders */}
                  <RemindersSection reminders={reminders} />

                  {/* Recommendations */}
                  <RecommendationsSection recommendations={recommendations} />

                  {/* Agent Info */}
                  <Card className="glass-card">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className={cn("w-2.5 h-2.5 rounded-full", activeAgentId ? "bg-yellow-500 animate-pulse" : "bg-emerald-500")} />
                          <div>
                            <p className="text-xs font-semibold">Calendar Orchestrator</p>
                            <p className="text-[10px] text-muted-foreground">Manager agent -- coordinates scheduling, conflicts, and reminders</p>
                          </div>
                        </div>
                        <Badge variant="outline" className="text-[10px]">
                          {activeAgentId ? 'Processing' : 'Ready'}
                        </Badge>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </ScrollArea>
            </div>

            {/* Right Chat Panel - 40% */}
            <div className="flex-[2] min-w-0 border-l border-border bg-card/50 flex flex-col">
              <ChatPanel
                messages={displayMessages}
                input={showSample ? '' : chatInput}
                isLoading={isLoading}
                onInputChange={(v) => { if (!showSample) setChatInput(v) }}
                onSend={() => { if (!showSample) sendMessage(chatInput) }}
                onQuickAction={(msg) => { if (!showSample) sendMessage(msg) }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
