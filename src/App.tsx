import { FormEvent, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  motion,
  useReducedMotion,
} from 'framer-motion';
import {
  CalendarDays,
  ChartNoAxesColumn,
  ChartPie,
  Check,
  CheckCheck,
  ChevronDown,
  CircleHelp,
  Command,
  FileText,
  LayoutDashboard,
  ListTodo,
  Moon,
  Plus,
  Search,
  Sparkles,
  Sun,
  UsersRound,
  X,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { Badge, Button, Card, EmptyState, Modal, ProgressRing, Skeleton, Toast, AnimatedNumber } from './ui/components.tsx';
import { itemVariants, listVariants, pageVariants } from './motion/variants.ts';

const DashboardStatusChart = lazy(() => import('./components/DashboardStatusChart.tsx'));

type User = { id: number; name: string; email: string; role: 'admin' | 'member' };
type Status = 'open' | 'in_progress' | 'done';
type Meeting = {
  id: number;
  title: string;
  meeting_date: string;
  attendees: number[];
  notes: string;
  created_by: number;
  action_items?: ActionItem[];
};
type ActionItem = {
  id: number;
  meeting_id: number;
  title: string;
  description: string;
  assignee_id: number;
  assignee_name?: string;
  due_date: string;
  status: Status;
  meeting_title?: string;
  meeting_date?: string;
};
type Fields = Record<string, string>;
type Notice = { message: string; tone: 'success' | 'error' } | null;
type Page = 'dashboard' | 'meetings' | 'detail' | 'form';

const statusNames: Record<Status, string> = { open: 'Open', in_progress: 'In progress', done: 'Done' };
const chartColors = ['#2563EB', '#E4B768', '#53846C'];
const statusOptions: Status[] = ['open', 'in_progress', 'done'];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function DraggableTask({ item, isOverdue }: { item: ActionItem; isOverdue: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: String(item.id) });
  return (
    <motion.article
      ref={setNodeRef}
      layout
      variants={itemVariants}
      className={`kanban-task ${isDragging ? 'dragging' : ''}`}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scaleX(${transform.scaleX}) scaleY(${transform.scaleY})` } : undefined}
      {...listeners}
      {...attributes}
      whileHover={{ y: -3, rotate: 0.25 }}
      whileTap={{ scale: 0.98 }}
    >
      <div className="task-card-heading">
        <span className={`task-check ${item.status === 'done' ? 'checked' : ''}`} aria-hidden="true">
          {item.status === 'done' ? <Check size={13} /> : null}
        </span>
        <p>{item.title}</p>
        {isOverdue && <span className="overdue-dot" title="Overdue" />}
      </div>
      <p className="task-description">{item.description || 'No description provided.'}</p>
      <div className="task-card-footer">
        <span className="task-meeting">{item.meeting_title || 'Meeting'}</span>
        <span className={isOverdue ? 'task-due late' : 'task-due'}><CalendarDays size={12} />{item.due_date}</span>
      </div>
    </motion.article>
  );
}

function KanbanColumn({ status, items, isOverdue }: { status: Status; items: ActionItem[]; isOverdue: (item: ActionItem) => boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <div ref={setNodeRef} className={`kanban-column ${isOver ? 'drop-hover' : ''}`}>
      <div className="kanban-column-head">
        <div><span className={`column-dot ${status}`} /><h3>{statusNames[status]}</h3></div>
        <span className="column-count">{items.length}</span>
      </div>
      <motion.div layout className="kanban-stack" variants={listVariants} initial="hidden" animate="show">
        <AnimatePresence mode="popLayout">
          {items.map(item => <DraggableTask key={item.id} item={item} isOverdue={isOverdue(item)} />)}
        </AnimatePresence>
        {!items.length && <div className="drop-placeholder">Drop an item here</div>}
      </motion.div>
    </div>
  );
}

function FieldError({ children }: { children?: string }) {
  return (
    <AnimatePresence initial={false}>
      {children && <motion.span className="field-error" role="alert" initial={{ opacity: 0, height: 0, y: -3 }} animate={{ opacity: 1, height: 'auto', y: 0 }} exit={{ opacity: 0, height: 0 }}>{children}</motion.span>}
    </AnimatePresence>
  );
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => localStorage.getItem('mnh-theme') === 'dark' ? 'dark' : 'light');
  const [users, setUsers] = useState<User[]>([]);
  const [currentId, setCurrentId] = useState(Number(localStorage.getItem('mnh-user') || '1'));
  const [page, setPage] = useState<Page>('dashboard');
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [selected, setSelected] = useState<Meeting | null>(null);
  const [dashboardItems, setDashboardItems] = useState<ActionItem[]>([]);
  const [workspaceItems, setWorkspaceItems] = useState<ActionItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<Status | ''>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [fields, setFields] = useState<Fields>({});
  const [confirm, setConfirm] = useState<null | { kind: 'meeting' | 'item'; id: number }>(null);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);
  const [meetingForm, setMeetingForm] = useState({ title: '', meeting_date: todayIso(), attendees: [] as number[], notes: '' });
  const [itemForm, setItemForm] = useState({ title: '', description: '', assignee_id: '', due_date: todayIso(), status: 'open' });
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [meetingCount, setMeetingCount] = useState(0);
  const [chartMode, setChartMode] = useState<'bars' | 'donut'>('bars');
  const paletteInput = useRef<HTMLInputElement>(null);
  const meetingSearchInput = useRef<HTMLInputElement>(null);
  const reduceMotion = useReducedMotion();
  const current = users.find(u => u.id === currentId) || users[0];
  const clearNotice = useCallback(() => setNotice(null), []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('mnh-theme', theme);
  }, [theme]);

  useEffect(() => {
    const handleScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setScrolled(window.scrollY > 18);
      setScrollProgress(max > 0 ? window.scrollY / max : 0);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen(true);
        setPaletteQuery('');
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        setPage('meetings');
        window.setTimeout(() => meetingSearchInput.current?.focus(), 80);
      }
      if (event.key === 'Escape') {
        setPaletteOpen(false);
        setConfirm(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (paletteOpen) window.setTimeout(() => paletteInput.current?.focus(), 40);
  }, [paletteOpen]);

  async function api(url: string, options: RequestInit = {}) {
    const res = await fetch(url, {
      ...options,
      headers: { 'Content-Type': 'application/json', 'X-User-Id': String(currentId), ...(options.headers || {}) },
    });
    const data = res.status === 204 ? null : await res.json();
    if (!res.ok) throw { status: res.status, data };
    return data;
  }

  function showError(error: any) {
    setNotice({ message: error?.data?.error || error?.message || 'Something went wrong.', tone: 'error' });
  }
  function showSuccess(message: string) {
    setNotice({ message, tone: 'success' });
  }

  async function loadMeetings() {
    setLoading(true);
    try {
      const data = await api(`/api/meetings${search ? `?search=${encodeURIComponent(search)}` : ''}`);
      setMeetings(data);
      setMeetingCount(data.length);
    } catch (error) { showError(error); }
    finally { setLoading(false); }
  }

  async function loadDashboard() {
    setLoading(true);
    try {
      const [items, allItems, rows] = await Promise.all([
        api('/api/action-items?assignee=me'),
        api('/api/action-items'),
        api('/api/meetings'),
      ]);
      setDashboardItems(items);
      setWorkspaceItems(allItems);
      setMeetings(rows);
      setMeetingCount(rows.length);
    } catch (error) { showError(error); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    fetch('/api/users').then(res => res.json()).then(setUsers).catch(() => showError({ message: 'Unable to load users.' }));
  }, []);

  useEffect(() => {
    localStorage.setItem('mnh-user', String(currentId));
    if (page === 'dashboard') void loadDashboard();
  }, [currentId, page]);

  useEffect(() => {
    if (page === 'meetings') void loadMeetings();
  }, [page, search]);

  function openDashboard() { setPage('dashboard'); setPaletteOpen(false); }
  function openMeetings() { setPage('meetings'); setPaletteOpen(false); }

  async function openMeeting(id: number) {
    setLoading(true);
    try {
      const data = await api(`/api/meetings/${id}`);
      setSelected(data);
      setQuickAddOpen(false);
      setFields({});
      setPage('detail');
      setPaletteOpen(false);
      return data as Meeting;
    } catch (error) { showError(error); }
    finally { setLoading(false); }
  }

  function openCreate() {
    setEditingMeeting(null);
    setMeetingForm({ title: '', meeting_date: todayIso(), attendees: [], notes: '' });
    setFields({});
    setShakeKey(0);
    setPaletteOpen(false);
    setPage('form');
  }

  function openEdit(meeting: Meeting) {
    setEditingMeeting(meeting);
    setMeetingForm({ title: meeting.title, meeting_date: meeting.meeting_date, attendees: meeting.attendees, notes: meeting.notes });
    setFields({});
    setShakeKey(0);
    setPage('form');
  }

  function validateMeetingClient() {
    const next: Fields = {};
    if (meetingForm.title.trim().length < 3 || meetingForm.title.trim().length > 120) next.title = 'Title must be 3-120 characters.';
    if (!meetingForm.meeting_date) next.meeting_date = 'Meeting date is required.';
    if (!meetingForm.attendees.length) next.attendees = 'Select at least one attendee.';
    if (meetingForm.notes.trim().length < 10 || meetingForm.notes.trim().length > 5000) next.notes = 'Notes must be 10-5000 characters.';
    setFields(next);
    if (Object.keys(next).length) setShakeKey(key => key + 1);
    return Object.keys(next).length === 0;
  }

  async function saveMeeting(event: FormEvent) {
    event.preventDefault();
    if (!validateMeetingClient()) return;
    setSaving(true);
    try {
      const body = { title: meetingForm.title.trim(), meeting_date: meetingForm.meeting_date, attendees: meetingForm.attendees, notes: meetingForm.notes.trim() };
      await api(editingMeeting ? `/api/meetings/${editingMeeting.id}` : '/api/meetings', {
        method: editingMeeting ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      });
      setFields({});
      showSuccess(editingMeeting ? 'Meeting updated.' : 'Meeting created.');
      setPage('meetings');
      await loadMeetings();
    } catch (error: any) {
      setFields(error?.data?.fields || {});
      showError(error);
    } finally { setSaving(false); }
  }

  function validateItemClient() {
    const next: Fields = {};
    if (itemForm.title.trim().length < 3 || itemForm.title.trim().length > 120) next.title = 'Title must be 3-120 characters.';
    if (!itemForm.assignee_id) next.assignee_id = 'Assignee is required.';
    if (!itemForm.due_date) next.due_date = 'Due date is required.';
    else if (selected && itemForm.due_date < selected.meeting_date) next.due_date = 'Due date cannot be before the meeting date.';
    setFields(next);
    if (Object.keys(next).length) setShakeKey(key => key + 1);
    return Object.keys(next).length === 0;
  }

  async function addItem(event: FormEvent) {
    event.preventDefault();
    if (!selected || !validateItemClient()) return;
    setSaving(true);
    try {
      await api(`/api/meetings/${selected.id}/action-items`, {
        method: 'POST',
        body: JSON.stringify({ ...itemForm, title: itemForm.title.trim(), description: itemForm.description.trim(), assignee_id: Number(itemForm.assignee_id) }),
      });
      setItemForm({ title: '', description: '', assignee_id: '', due_date: selected.meeting_date, status: 'open' });
      setFields({});
      showSuccess('Action item added.');
      await openMeeting(selected.id);
      await loadDashboard();
    } catch (error: any) {
      setFields(error?.data?.fields || {});
      showError(error);
    } finally { setSaving(false); }
  }

  function celebrate(big = false) {
    if (reduceMotion) return;
    confetti({
      particleCount: big ? 100 : 38,
      spread: big ? 72 : 48,
      origin: { y: 0.72 },
      scalar: big ? 0.95 : 0.72,
      colors: ['#2563EB', '#60A5FA', '#A5B4FC', '#E5B866'],
    });
  }

  async function updateItemStatus(item: ActionItem, status: Status) {
    if (item.status === status) return;
    try {
      // Members are allowed to send only the status field; the API enforces that boundary.
      await api(`/api/action-items/${item.id}`, { method: 'PUT', body: JSON.stringify({ status }) });
      showSuccess(status === 'done' ? 'Task complete. Nicely done!' : 'Action item updated.');
      if (status === 'done') celebrate();
      if (selected) {
        const fresh = await api(`/api/meetings/${selected.id}`) as Meeting;
        setSelected(fresh);
        if (status === 'done' && fresh.action_items?.length && fresh.action_items.every(task => task.status === 'done')) {
          celebrate(true);
          showSuccess('Every action item is complete. Meeting wrapped!');
        }
      }
      await loadDashboard();
    } catch (error) {
      showError(error);
      if (page === 'dashboard') await loadDashboard();
      if (selected) {
        const fresh = await api(`/api/meetings/${selected.id}`).catch(() => null);
        if (fresh) setSelected(fresh);
      }
    }
  }

  function handleDrop(event: DragEndEvent) {
    const destination = event.over?.id;
    if (!event.active || !destination || !statusOptions.includes(destination as Status)) return;
    const item = dashboardItems.find(task => String(task.id) === String(event.active.id));
    if (item) void updateItemStatus(item, destination as Status);
  }

  async function deleteConfirmed() {
    if (!confirm) return;
    try {
      await api(confirm.kind === 'meeting' ? `/api/meetings/${confirm.id}` : `/api/action-items/${confirm.id}`, { method: 'DELETE' });
      setConfirm(null);
      showSuccess(confirm.kind === 'meeting' ? 'Meeting deleted.' : 'Action item deleted.');
      if (confirm.kind === 'meeting') { setPage('meetings'); await loadMeetings(); }
      else if (selected) await openMeeting(selected.id);
      await loadDashboard();
    } catch (error) { showError(error); }
  }

  const canEditMeeting = (meeting: Meeting) => current?.role === 'admin' || meeting.created_by === current?.id;
  const canEditItem = (item: ActionItem) => current?.role === 'admin' || item.assignee_id === current?.id;
  const overdue = (item: ActionItem) => item.status !== 'done' && item.due_date < todayIso();
  const attendeeNames = (meeting: Meeting) => meeting.attendees.map(id => users.find(user => user.id === id)?.name).filter(Boolean).join(', ');
  const visibleItems = useMemo(() => statusFilter ? dashboardItems.filter(item => item.status === statusFilter) : dashboardItems, [dashboardItems, statusFilter]);
  const openCount = workspaceItems.filter(item => item.status === 'open').length;
  const completedCount = workspaceItems.filter(item => item.status === 'done').length;
  const overdueCount = workspaceItems.filter(overdue).length;
  const completion = workspaceItems.length ? Math.round(completedCount / workspaceItems.length * 100) : 0;
  const statusChart = statusOptions.map((status, index) => ({ name: statusNames[status], count: workspaceItems.filter(item => item.status === status).length, color: chartColors[index] }));
  const searchResults = meetings.filter(meeting => meeting.title.toLowerCase().includes(paletteQuery.toLowerCase())).slice(0, 5);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));

  const pageContent = () => {
    if (page === 'dashboard') return (
      <section className="dashboard-page">
        <div className="hero-heading">
          <div>
            <p className="eyebrow"><span className="eyebrow-mark" />Your workspace at a glance</p>
            <h1>Good morning, {current?.name.split(' ')[0]}<span className="greeting-dot">.</span></h1>
            <p className="heading-subtitle">A clear view of what’s moving and what needs your attention.</p>
          </div>
          <Button variant="primary" icon={<Plus size={17} />} onClick={openCreate}>New meeting</Button>
        </div>
        {loading ? <div className="stats-grid">{[1, 2, 3, 4].map(n => <Skeleton className="stat-skeleton" key={n} />)}</div> : (
          <motion.div className="stats-grid" variants={listVariants} initial="hidden" animate="show">
            {[
              { label: 'Meetings', value: meetingCount, icon: <CalendarDays />, foot: 'in your workspace', tone: 'green' },
              { label: 'Open items', value: openCount, icon: <ListTodo />, foot: 'ready to pick up', tone: 'amber' },
              { label: 'Overdue', value: overdueCount, icon: <CircleHelp />, foot: overdueCount ? 'needs attention' : 'you’re all caught up', tone: 'rose' },
              { label: 'Completed', value: completedCount, icon: <CheckCheck />, foot: `${completion}% completion`, tone: 'blue' },
            ].map(stat => (
              <motion.div className={`stat-card ${stat.tone}`} key={stat.label} variants={itemVariants} whileHover={{ y: -3 }}>
                <div className="stat-card-top"><span className="stat-label">{stat.label}</span><span className="stat-icon">{stat.icon}</span></div>
                <strong className="stat-number"><AnimatedNumber value={stat.value} /></strong>
                <span className="stat-foot">{stat.foot}</span>
              </motion.div>
            ))}
          </motion.div>
        )}

        <div className="analytics-row">
          <Card className="completion-card">
          <div className="chart-card-heading"><div><p className="eyebrow">Progress</p><h2>Workspace progress</h2></div><Badge tone="soft">{workspaceItems.length} total</Badge></div>
            <div className="completion-content">
              <ProgressRing value={completion} />
            <div className="completion-copy"><strong>{completedCount} of {workspaceItems.length}</strong><span>items completed</span><div className="mini-legend"><i /><span>Completion rate</span></div></div>
            </div>
          </Card>
          <Card className="chart-card">
            <div className="chart-card-heading"><div><p className="eyebrow">By status</p><h2>Workload snapshot</h2></div><div className="chart-controls"><div className="chart-switch" role="group" aria-label="Choose chart style"><button className={chartMode === 'bars' ? 'selected' : ''} aria-label="Show bar chart" aria-pressed={chartMode === 'bars'} onClick={() => setChartMode('bars')}><ChartNoAxesColumn size={14} /></button><button className={chartMode === 'donut' ? 'selected' : ''} aria-label="Show donut chart" aria-pressed={chartMode === 'donut'} onClick={() => setChartMode('donut')}><ChartPie size={14} /></button></div><Badge tone="soft"><Sparkles size={12} /> Live</Badge></div></div>
            <div className="chart-body"><Suspense fallback={<Skeleton className="chart-loading" />}><DashboardStatusChart data={statusChart} mode={chartMode} total={workspaceItems.length} /></Suspense></div>
          </Card>
        </div>

        <div className="section-title-row">
          <div><p className="eyebrow">Your next steps</p><h2>My action items</h2></div>
          <label className="filter-control"><span>Show</span><select value={statusFilter} onChange={event => setStatusFilter(event.target.value as Status | '')} aria-label="Filter action items by status"><option value="">All statuses</option>{statusOptions.map(status => <option value={status} key={status}>{statusNames[status]}</option>)}</select></label>
        </div>
        {loading ? <div className="kanban-board">{statusOptions.map(status => <Skeleton className="kanban-skeleton" key={status} />)}</div> :
          dashboardItems.length === 0 ? (
            <EmptyState title="A clear runway." description="Action items assigned to you will show up here. Visit a meeting to create your first next step." action={<Button variant="primary" icon={<CalendarDays size={16} />} onClick={openMeetings}>Browse meetings</Button>} />
          ) : visibleItems.length === 0 ? (
            <EmptyState title={`No ${statusNames[statusFilter as Status].toLowerCase()} items.`} description="Try another status filter to see more of your tasks." action={<Button variant="secondary" onClick={() => setStatusFilter('')}>Show all tasks</Button>} />
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDrop}>
              <div className="kanban-board">
                {statusOptions.map(status => <KanbanColumn key={status} status={status} items={visibleItems.filter(item => item.status === status)} isOverdue={overdue} />)}
              </div>
              <p className="board-hint"><span className="drag-grip" /> Drag a task to update its status. Updates are saved to your workspace.</p>
            </DndContext>
          )}
      </section>
    );

    if (page === 'meetings') return (
      <section className="meetings-page">
        <div className="page-title-line"><div><p className="eyebrow">Your archive</p><h1>Meetings <span className="title-count">{meetingCount}</span></h1><p className="heading-subtitle">Notes, decisions, and the next steps that keep work moving.</p></div><Button variant="primary" icon={<Plus size={17} />} onClick={openCreate}>New meeting</Button></div>
        <div className="meeting-toolbar">
          <label className="search-field"><Search size={17} /><input ref={meetingSearchInput} aria-label="Search meetings by title" placeholder="Search meetings…" value={search} onChange={event => setSearch(event.target.value)} /></label>
          <span className="toolbar-note"><UsersRound size={15} /> {meetingCount} conversations</span>
        </div>
        {loading ? <div className="meeting-card-grid">{[1, 2, 3].map(n => <Skeleton className="meeting-skeleton" key={n} />)}</div> :
          meetings.length === 0 ? (
            <EmptyState title={search ? 'No meeting matches that search.' : 'Your first meeting starts here.'} description={search ? 'Try another title or clear your search.' : 'Capture the conversation, invite the right people, and keep the follow-through together.'} action={search ? <Button variant="secondary" onClick={() => setSearch('')}>Clear search</Button> : <Button variant="primary" icon={<Plus size={16} />} onClick={openCreate}>Create a meeting</Button>} />
          ) : (
            <LayoutGroup>
              <motion.div className="meeting-card-grid" variants={listVariants} initial="hidden" animate="show">
                <AnimatePresence mode="popLayout">
                  {meetings.map(meeting => (
                    <motion.article
                      className="meeting-card"
                      key={meeting.id}
                      layout
                      variants={itemVariants}
                      whileHover={reduceMotion ? undefined : { y: -5, rotateX: 1.2, rotateY: -0.5 }}
                      transition={{ type: 'spring', stiffness: 280, damping: 22 }}
                    >
                      <div className="meeting-card-top">
                        <span className="meeting-date-chip"><CalendarDays size={14} />{new Date(`${meeting.meeting_date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        <button className="more-button" aria-label={`Preview notes for ${meeting.title}`} aria-expanded={previewId === meeting.id} onClick={() => setPreviewId(previewId === meeting.id ? null : meeting.id)}><ChevronDown size={17} className={previewId === meeting.id ? 'turn' : ''} /></button>
                      </div>
                      <button className="meeting-card-title" onClick={() => void openMeeting(meeting.id)}><h2>{meeting.title}</h2><span className="card-open-arrow">↗</span></button>
                      <p className="meeting-card-meta"><UsersRound size={14} />{attendeeNames(meeting) || 'No attendees'}</p>
                      <AnimatePresence initial={false}>
                        {previewId === meeting.id && <motion.p className="meeting-preview" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>{meeting.notes}</motion.p>}
                      </AnimatePresence>
                      <div className="meeting-card-bottom">
                        <button className="subtle-link" onClick={() => void openMeeting(meeting.id)}><FileText size={14} /> Open notes</button>
                        {canEditMeeting(meeting) && <div className="meeting-card-actions"><button onClick={() => openEdit(meeting)}>Edit</button><button className="danger-text" onClick={() => setConfirm({ kind: 'meeting', id: meeting.id })}>Delete</button></div>}
                      </div>
                    </motion.article>
                  ))}
                </AnimatePresence>
              </motion.div>
            </LayoutGroup>
          )}
      </section>
    );

    if (page === 'form') return (
      <section className="form-page">
        <button className="back-link" onClick={openMeetings}>← <span>Back to meetings</span></button>
        <div className="form-heading"><p className="eyebrow">{editingMeeting ? 'Make it current' : 'Capture the conversation'}</p><h1>{editingMeeting ? 'Edit meeting' : 'Create a meeting'}</h1><p className="heading-subtitle">Keep the important details and the people involved in one place.</p></div>
        <motion.form key={`meeting-form-${shakeKey}`} className="meeting-form" onSubmit={saveMeeting} noValidate animate={shakeKey ? { x: [0, -7, 7, -5, 5, 0] } : undefined} transition={{ duration: 0.32 }}>
          <div className="form-section-kicker"><span>01</span><div><h2>Meeting details</h2><p>Set a clear title and date for your notes.</p></div></div>
          <div className="form-two-col">
            <label className="float-field"><span>Meeting title</span><input placeholder=" " value={meetingForm.title} onChange={event => setMeetingForm({ ...meetingForm, title: event.target.value })} aria-invalid={!!fields.title} /><FieldError>{fields.title}</FieldError></label>
            <label className="float-field"><span>Meeting date</span><input type="date" value={meetingForm.meeting_date} onChange={event => setMeetingForm({ ...meetingForm, meeting_date: event.target.value })} aria-invalid={!!fields.meeting_date} /><FieldError>{fields.meeting_date}</FieldError></label>
          </div>
          <fieldset className="attendee-fieldset"><legend>Who was there?</legend><p className="field-hint">Choose at least one fictional teammate. They can be assigned action items.</p><div className="attendee-grid">{users.map(user => (
            <label className={`attendee-choice ${meetingForm.attendees.includes(user.id) ? 'selected' : ''}`} key={user.id}>
              <input type="checkbox" checked={meetingForm.attendees.includes(user.id)} onChange={event => setMeetingForm({ ...meetingForm, attendees: event.target.checked ? [...meetingForm.attendees, user.id] : meetingForm.attendees.filter(id => id !== user.id) })} />
              <span className="mini-avatar">{user.name.split(' ').map(part => part[0]).join('')}</span><span>{user.name}</span>{meetingForm.attendees.includes(user.id) && <Check size={15} />}
            </label>
          ))}</div><FieldError>{fields.attendees}</FieldError></fieldset>
          <label className="float-field notes-field"><span>Meeting notes</span><textarea rows={7} placeholder=" " value={meetingForm.notes} onChange={event => setMeetingForm({ ...meetingForm, notes: event.target.value })} aria-invalid={!!fields.notes} /><FieldError>{fields.notes}</FieldError><small className="character-count">{meetingForm.notes.trim().length}/5000 characters</small></label>
          <div className="form-actions"><Button type="button" onClick={openMeetings}>Cancel</Button><Button type="submit" variant="primary" loading={saving} icon={<Check size={16} />}>{editingMeeting ? 'Save changes' : 'Create meeting'}</Button></div>
        </motion.form>
      </section>
    );

    if (page === 'detail' && selected) return (
      <section className="detail-page">
        <button className="back-link" onClick={openMeetings}>← <span>All meetings</span></button>
        <div className="detail-banner">
          <div className="detail-banner-main"><span className="meeting-date-chip"><CalendarDays size={14} />{new Date(`${selected.meeting_date}T00:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}</span><h1>{selected.title}</h1><p><UsersRound size={15} />{attendeeNames(selected)}</p></div>
          <div className="detail-actions">{canEditMeeting(selected) && <Button onClick={() => openEdit(selected)}>Edit meeting</Button>}{canEditMeeting(selected) && <Button variant="danger" onClick={() => setConfirm({ kind: 'meeting', id: selected.id })}>Delete</Button>}</div>
        </div>
        <div className="timeline-layout">
          <div className="meeting-timeline">
            <div className="timeline-entry">
              <span className="timeline-node notes-node"><FileText size={15} /></span>
              <Card className="timeline-card notes-card"><div className="timeline-card-heading"><div><p className="eyebrow">Meeting notes</p><h2>What we discussed</h2></div><Badge tone="soft">Notes</Badge></div><p>{selected.notes}</p></Card>
            </div>
            <div className="timeline-entry action-timeline-entry">
              <span className="timeline-node action-node"><ListTodo size={15} /></span>
              <div className="timeline-tasks">
                <div className="timeline-card-heading"><div><p className="eyebrow">Follow-through</p><h2>Action items <span className="inline-count">{selected.action_items?.length || 0}</span></h2></div><span className="timeline-hint">{quickAddOpen ? 'Add a clear owner and due date.' : 'Keep every next step visible.'}</span></div>
                <AnimatePresence initial={false}>
                  {quickAddOpen && <motion.form className="quick-add-form" onSubmit={addItem} noValidate initial={{ opacity: 0, height: 0, y: -8 }} animate={{ opacity: 1, height: 'auto', y: 0 }} exit={{ opacity: 0, height: 0, y: -5 }} transition={{ duration: 0.22 }}>
                    <label className="float-field"><span>Task title</span><input placeholder=" " value={itemForm.title} onChange={event => setItemForm({ ...itemForm, title: event.target.value })} /><FieldError>{fields.title}</FieldError></label>
                    <label className="float-field"><span>Description (optional)</span><textarea rows={2} placeholder=" " value={itemForm.description} onChange={event => setItemForm({ ...itemForm, description: event.target.value })} /></label>
                    <div className="form-two-col">
                      <label className="select-field">Assignee<select value={itemForm.assignee_id} onChange={event => setItemForm({ ...itemForm, assignee_id: event.target.value })}><option value="">Select attendee</option>{users.filter(user => selected.attendees.includes(user.id)).map(user => <option key={user.id} value={user.id}>{user.name}</option>)}</select><FieldError>{fields.assignee_id}</FieldError></label>
                      <label className="select-field">Due date<input type="date" value={itemForm.due_date} onChange={event => setItemForm({ ...itemForm, due_date: event.target.value })} /><FieldError>{fields.due_date}</FieldError></label>
                    </div>
                    <label className="select-field">Status<select value={itemForm.status} onChange={event => setItemForm({ ...itemForm, status: event.target.value })}><option value="open">Open</option><option value="in_progress">In progress</option><option value="done">Done</option></select></label>
                    <Button type="submit" variant="primary" loading={saving} icon={<Plus size={15} />}>Add action item</Button>
                  </motion.form>}
                </AnimatePresence>
                {!selected.action_items?.length ? <EmptyState title="No action items yet." description="Add a next step to turn this conversation into progress." action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setQuickAddOpen(true)}>Add first action item</Button>} /> :
                  <motion.div className="timeline-action-list" variants={listVariants} initial="hidden" animate="show">
                    {selected.action_items.map(item => (
                      <motion.article className={`timeline-action ${item.status === 'done' ? 'complete' : ''}`} key={item.id} variants={itemVariants} layout>
                        <span className={`timeline-task-check ${item.status === 'done' ? 'checked' : ''}`}>{item.status === 'done' ? <Check size={14} /> : null}</span>
                        <div className="timeline-task-main"><div className="task-title-line"><h3>{item.title}</h3><Badge tone={item.status}>{statusNames[item.status]}</Badge></div><p>{item.description || 'No description provided.'}</p><span className="task-subline">Assigned to {item.assignee_name} <i /> Due {item.due_date}{overdue(item) && <strong className="overdue-inline">Overdue</strong>}</span></div>
                        {canEditItem(item) && <select className="task-status-select" aria-label={`Status for ${item.title}`} value={item.status} onChange={event => void updateItemStatus(item, event.target.value as Status)}>{statusOptions.map(status => <option value={status} key={status}>{statusNames[status]}</option>)}</select>}
                        {canEditItem(item) && <button className="icon-delete" aria-label={`Delete ${item.title}`} onClick={() => setConfirm({ kind: 'item', id: item.id })}><X size={15} /></button>}
                      </motion.article>
                    ))}
                  </motion.div>}
              </div>
            </div>
          </div>
          <aside className="meeting-side-summary">
            <Card className="side-summary-card"><p className="eyebrow">Meeting pulse</p><h2>{selected.action_items?.filter(item => item.status === 'done').length || 0}<span>/{selected.action_items?.length || 0}</span></h2><p>action items complete</p><ProgressRing value={selected.action_items?.length ? Math.round((selected.action_items.filter(item => item.status === 'done').length / selected.action_items.length) * 100) : 0} /></Card>
            <Card className="side-summary-card"><p className="eyebrow">Attending</p><div className="side-attendees">{selected.attendees.map(id => { const user = users.find(person => person.id === id); return user ? <span className="attendee-avatar" title={user.name} key={id}>{user.name.split(' ').map(part => part[0]).join('')}</span> : null; })}</div><span className="muted">{selected.attendees.length} teammates</span></Card>
          </aside>
        </div>
      </section>
    );
    return null;
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="app-shell">
        <motion.div className="scroll-progress" style={{ scaleX: scrollProgress }} />
        <div className="ambient ambient-one" /><div className="ambient ambient-two" />
        <motion.header className={`topbar ${scrolled ? 'compact' : ''}`} animate={{ height: scrolled ? 66 : 78 }} transition={{ duration: 0.22 }}>
          <button className="brand" onClick={openDashboard} aria-label="Meeting Notes Hub home"><span className="brand-mark"><span>m</span></span><span className="brand-name">meeting<span>notes</span></span></button>
          <nav aria-label="Primary navigation">
            <button className={page === 'dashboard' ? 'nav-active' : ''} onClick={openDashboard}><LayoutDashboard size={16} />Dashboard</button>
            <button className={page !== 'dashboard' ? 'nav-active' : ''} onClick={openMeetings}><CalendarDays size={16} />Meetings</button>
          </nav>
          <div className="topbar-spacer" />
          <button className="command-shortcut" aria-label="Open command palette" onClick={() => setPaletteOpen(true)}><Search size={15} /><span>Quick find</span><kbd><Command size={11} /> K</kbd></button>
          <motion.button className="theme-toggle" type="button" aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} aria-pressed={theme === 'dark'} onClick={() => setTheme(value => value === 'light' ? 'dark' : 'light')} whileTap={{ scale: 0.9 }}>
            <AnimatePresence mode="wait" initial={false}><motion.span key={theme} initial={{ opacity: 0, rotate: -35, scale: .7 }} animate={{ opacity: 1, rotate: 0, scale: 1 }} exit={{ opacity: 0, rotate: 35, scale: .7 }} transition={{ duration: .18 }}>{theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}</motion.span></AnimatePresence>
          </motion.button>
          <label className="user-switcher">
            <motion.span className={`user-avatar ${current?.role || 'member'}`} key={current?.id} initial={{ scale: .7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>{current?.name.split(' ').map(part => part[0]).join('') || 'M'}</motion.span>
            <span className="user-picker-copy"><span className="user-name">{current?.name || 'Loading user'}</span><Badge tone={current?.role === 'admin' ? 'admin' : 'member'}>{current?.role || 'member'}</Badge></span>
            <select value={currentId} onChange={event => setCurrentId(Number(event.target.value))} aria-label="Switch fictional user">{users.map(user => <option key={user.id} value={user.id}>{user.name} ({user.role})</option>)}</select>
            <ChevronDown size={14} className="user-chevron" />
          </label>
        </motion.header>

        <main className="app-main">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={page} className="page-transition" variants={pageVariants} initial="initial" animate="animate" exit="exit">
              {pageContent()}
            </motion.div>
          </AnimatePresence>
        </main>

        <footer className="app-footer"><span className="footer-mark">m</span><span>Thoughtful meetings. Clear next steps.</span><span>Meeting Notes Hub <i /> {new Date().getFullYear()}</span></footer>
        {page === 'detail' && selected && <motion.button className="quick-add-fab" type="button" aria-label={quickAddOpen ? 'Close quick add form' : 'Quick add action item'} aria-expanded={quickAddOpen} onClick={() => setQuickAddOpen(value => !value)} whileHover={{ y: -3, scale: 1.03 }} whileTap={{ scale: .94 }}><motion.span animate={{ rotate: quickAddOpen ? 45 : 0 }}><Plus size={19} /></motion.span><span>{quickAddOpen ? 'Close' : 'Quick add'}</span></motion.button>}
        <Toast message={notice?.message || ''} tone={notice?.tone} onClose={clearNotice} />

        <Modal open={Boolean(confirm)} title={`Delete ${confirm?.kind || 'record'}?`} description={`This ${confirm?.kind || 'record'} and any related data will be permanently deleted.`} onClose={() => setConfirm(null)}>
          <div className="dialog-actions"><Button onClick={() => setConfirm(null)}>Keep it</Button><Button variant="danger" onClick={() => void deleteConfirmed()}>Delete permanently</Button></div>
        </Modal>

        <Modal open={paletteOpen} title="Jump to anything" description="Search meetings or choose a quick action." onClose={() => setPaletteOpen(false)}>
          <div className="palette-content">
            <label className="palette-search"><Search size={17} /><input ref={paletteInput} value={paletteQuery} onChange={event => setPaletteQuery(event.target.value)} placeholder="Search meetings…" /><kbd>Esc</kbd></label>
            <div className="palette-actions">
              <button onClick={openDashboard}><LayoutDashboard size={16} /><span>Go to dashboard</span></button>
              <button onClick={openMeetings}><CalendarDays size={16} /><span>Browse meetings</span></button>
              <button onClick={openCreate}><Plus size={16} /><span>Create a meeting</span></button>
            </div>
            {paletteQuery && <div className="palette-results"><p className="eyebrow">Matching meetings</p>{searchResults.map(meeting => <button key={meeting.id} onClick={() => void openMeeting(meeting.id)}><FileText size={15} /><span>{meeting.title}</span><small>{meeting.meeting_date}</small></button>)}{!searchResults.length && <p className="muted">No matching meeting titles.</p>}</div>}
          </div>
        </Modal>
      </div>
    </MotionConfig>
  );
}
