import React, { createContext, FormEvent, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  BarChart3, Bell, Briefcase, CalendarDays, CheckCheck, CheckCircle2, Clock3,
  FolderKanban, LayoutDashboard, ListTodo, LogOut, MessageSquareText, Plus, RefreshCw,
  Search, Settings as SettingsIcon, Shield, Trash2, UserPlus, Users, X,
} from 'lucide-react'
import {
  Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { isAxiosError } from 'axios'
import { api } from './api'

type Project = {
  id: number
  nom: string
  description: string
  dateDebut: string
  dateFin: string
  dateCreation?: string
  statut: string
  ownerId: number
  progress: number
}
type Task = {
  id: number
  titre: string
  description: string
  priorite: string
  statut: string
  priority?: string
  status?: string
  dateDebut: string
  dateEcheance: string
  pourcentageAvancement: number
  projectId: number
  assignedUserId: number | null
  createdAt?: string
  updatedAt?: string
}
type User = { id: number; nom: string; prenom: string; email: string; telephone: string; role: string; actif: boolean; dateCreation?: string }
type UserOption = Pick<User, 'id' | 'nom' | 'prenom'> & Partial<Pick<User, 'email' | 'actif'>>
type ProjectMember = { id: number; projectId: number; userId: number; roleProjet: string; dateAjout: string }
type NotificationItem = {
  id: number; title: string; description: string; type: string; createdAt: string; read: boolean
  recipientId: number; projectId: number | null; taskId: number | null; link: string | null
}
type NotificationPage = { content: NotificationItem[]; page: number; size: number; totalElements: number; totalPages: number }
type SearchItem = { id: number; title: string; subtitle: string; category: string; href: string; projectId: number | null; extra: string | null }
type SearchResponse = { users: SearchItem[]; projects: SearchItem[]; tasks: SearchItem[]; members: SearchItem[] }
type SearchContextValue = { query: string; setQuery: (query: string) => void }

const SearchContext = createContext<SearchContextValue | null>(null)
const nav = [
  ['Tableau de bord', '/', 'dashboard'], ['Mes projets', '/projects', 'projects'],
  ['Toutes les tâches', '/tasks', 'tasks'], ['Board', '/board', 'board'],
  ['Calendrier', '/calendar', 'calendar'], ['Équipe', '/team', 'team'],
  ['Rapports', '/reports', 'reports'], ['Paramètres', '/settings', 'settings'],
] as const
const icons = [LayoutDashboard, FolderKanban, ListTodo, LayoutDashboard, CalendarDays, Users, BarChart3, SettingsIcon]
const taskColumns = [
  ['TODO', 'À faire'], ['IN_PROGRESS', 'En cours'], ['IN_REVIEW', 'En révision'],
  ['DONE', 'Terminée'], ['BLOCKED', 'Bloquée'],
] as const
const boardColumns = [
  ['TODO', 'À faire', 'todo'], ['IN_PROGRESS', 'En cours', 'in-progress'],
  ['IN_REVIEW', 'En révision', 'in-review'], ['DONE', 'Terminé', 'done'],
  ['BLOCKED', 'Bloquée', 'blocked'],
] as const
const legacyStatuses: Record<string, string> = {
  A_FAIRE: 'TODO', EN_COURS: 'IN_PROGRESS', EN_REVISION: 'IN_REVIEW',
  TERMINEE: 'DONE', BLOQUEE: 'BLOCKED',
}
const legacyPriorities: Record<string, string> = {
  BASSE: 'LOW', MOYENNE: 'MEDIUM', HAUTE: 'HIGH', CRITIQUE: 'URGENT',
}

function useGlobalSearch() {
  const context = useContext(SearchContext)
  if (!context) throw new Error('La recherche globale doit être utilisée dans Shell.')
  return context
}

function apiError(error: unknown, fallback: string) {
  if (!isAxiosError(error)) return fallback
  const data = error.response?.data as { detail?: string; message?: string; error?: string } | undefined
  return data?.detail || data?.message || data?.error || fallback
}

function storedUser(): Partial<User> {
  const value = localStorage.getItem('gestionpro_user')
  if (!value) return {}
  try {
    return JSON.parse(value) as Partial<User>
  } catch {
    return {}
  }
}

function taskStatus(task: Task) {
  return task.status || legacyStatuses[task.statut] || task.statut
}

function taskPriority(task: Task) {
  return task.priority || legacyPriorities[task.priorite] || task.priorite
}

function canManageProject(project: Project, user: Partial<User>, memberships: ProjectMember[]) {
  return user.role === 'ADMIN'
    || project.ownerId === user.id
    || memberships.some(member => member.projectId === project.id
      && member.userId === user.id
      && member.roleProjet === 'RESPONSABLE')
}

function notificationIcon(type: string) {
  if (type.includes('TASK') || type.includes('DEADLINE')) return ListTodo
  if (type.includes('PROJECT')) return FolderKanban
  if (type.includes('USER_ADDED')) return UserPlus
  if (type.includes('ACCOUNT')) return Shield
  if (type === 'COMMENT') return MessageSquareText
  return Bell
}

function formatNotificationDate(value: string) {
  return new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
}

function NotificationCenter({ userId }: { userId?: number }) {
  const [open, setOpen] = useState(false)
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  const loadNotifications = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [notificationResponse, countResponse] = await Promise.all([
        api.get<NotificationPage>('/api/notifications', { params: { page: 0, size: 8 } }),
        api.get<{ count: number }>('/api/notifications/unread-count'),
      ])
      setNotifications(notificationResponse.data.content)
      setUnreadCount(countResponse.data.count)
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de charger les notifications.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadNotifications()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadNotifications()
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [loadNotifications, userId])

  useEffect(() => {
    if (!open) return
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  async function markRead(id: number) {
    try {
      await api.patch(`/api/notifications/${id}/read`)
      await loadNotifications()
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de marquer la notification comme lue.'))
    }
  }

  async function markAllRead() {
    try {
      await api.patch('/api/notifications/read-all')
      await loadNotifications()
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de tout marquer comme lu.'))
    }
  }

  async function removeNotification(id: number) {
    try {
      await api.delete(`/api/notifications/${id}`)
      await loadNotifications()
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de supprimer cette notification.'))
    }
  }

  return (
    <div className="notification-center" ref={containerRef}>
      <button className={`icon-button notification-trigger ${unreadCount ? 'has-unread' : ''}`}
        aria-label={unreadCount ? `Notifications, ${unreadCount} non lues` : 'Notifications'}
        aria-expanded={open} aria-controls="notification-panel" onClick={() => {
          if (!open) void loadNotifications()
          setOpen(value => !value)
        }}>
        <Bell size={19} />
        {unreadCount > 0 && <span className="notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>
      {open && <section className="notification-panel" id="notification-panel" aria-label="Notifications">
        <div className="notification-heading">
          <div><strong>Notifications</strong><small>{unreadCount ? `${unreadCount} non lue(s)` : 'Vous êtes à jour'}</small></div>
          <div className="notification-actions">
            <button className="notification-close" aria-label="Actualiser les notifications" onClick={() => void loadNotifications()}>
              <RefreshCw size={15} />
            </button>
            {unreadCount > 0 && <button className="notification-action" onClick={() => void markAllRead()}>
              <CheckCheck size={15} />Tout lire
            </button>}
            <button className="notification-close" aria-label="Fermer les notifications" onClick={() => setOpen(false)}><X size={17} /></button>
          </div>
        </div>
        <div className="notification-list" aria-live="polite">
          {loading && <p className="notification-message">Chargement des notifications…</p>}
          {!loading && error && <p className="notification-message error" role="alert">{error}</p>}
          {!loading && !error && notifications.map(notification => {
            const Icon = notificationIcon(notification.type)
            return <div className={`notification-item ${notification.read ? 'read' : 'unread'}`} key={notification.id}>
              <span className={`notification-type-icon ${notification.type.toLowerCase()}`}><Icon size={16} /></span>
              <span className="notification-copy">
                <Link className="notification-open-link" to={notification.link || '/notifications'} onClick={() => setOpen(false)}>
                  <strong>{notification.title}</strong>
                  <small>{notification.description}</small>
                  <time>{formatNotificationDate(notification.createdAt)}</time>
                </Link>
                <span className="notification-item-actions">
                  {!notification.read && <button onClick={() => void markRead(notification.id)}>Marquer comme lu</button>}
                  <button aria-label={`Supprimer la notification ${notification.title}`}
                    onClick={() => void removeNotification(notification.id)}><Trash2 size={13} /></button>
                </span>
              </span>
              {!notification.read && <span className="notification-unread-dot" aria-label="Non lue" />}
            </div>
          })}
          {!loading && !error && notifications.length === 0 && <p className="notification-message">Aucune notification pour le moment.</p>}
        </div>
        <Link className="notification-footer" to="/notifications" onClick={() => setOpen(false)}>Voir toutes les notifications</Link>
      </section>}
    </div>
  )
}

function NotificationsPage() {
  const [page, setPage] = useState(0)
  const [data, setData] = useState<NotificationPage | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await api.get<NotificationPage>('/api/notifications', { params: { page, size: 20 } })
      setData(response.data)
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de charger les notifications.'))
    } finally {
      setLoading(false)
    }
  }, [page])

  useEffect(() => { void load() }, [load])

  async function markRead(id: number) {
    try {
      await api.patch(`/api/notifications/${id}/read`)
      await load()
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de marquer la notification comme lue.'))
    }
  }

  async function markAllRead() {
    try {
      await api.patch('/api/notifications/read-all')
      await load()
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de tout marquer comme lu.'))
    }
  }

  async function removeNotification(id: number) {
    try {
      await api.delete(`/api/notifications/${id}`)
      await load()
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de supprimer cette notification.'))
    }
  }

  const unreadOnPage = data?.content.some(notification => !notification.read) ?? false
  return <>
    <div className="page-heading">
      <div><h1>Notifications</h1><p>Vos notifications récentes et rappels de tâches.</p></div>
      {unreadOnPage && <button className="secondary-button" onClick={() => void markAllRead()}>Tout marquer comme lu</button>}
    </div>
    {error && <div className="error" role="alert">{error}</div>}
    <section className="panel all-notifications">
      {loading ? <div className="loading">Chargement des notifications…</div>
        : data?.content.length
          ? data.content.map(notification => {
            const Icon = notificationIcon(notification.type)
            return <article className={`notification-item ${notification.read ? 'read' : 'unread'}`} key={notification.id}>
              <span className={`notification-type-icon ${notification.type.toLowerCase()}`}><Icon size={17} /></span>
              <div className="notification-copy">
                <Link className="notification-open-link" to={notification.link || '/notifications'}>
                  <strong>{notification.title}</strong><small>{notification.description}</small>
                  <time>{formatNotificationDate(notification.createdAt)}</time>
                </Link>
              </div>
              <span className="notification-item-actions">
                {!notification.read && <button onClick={() => void markRead(notification.id)}>Marquer comme lu</button>}
                <button aria-label={`Supprimer la notification ${notification.title}`}
                  onClick={() => void removeNotification(notification.id)}><Trash2 size={14} /></button>
              </span>
            </article>
          })
          : <p className="notification-message">Aucune notification pour le moment.</p>}
      {data && data.totalPages > 1 && <div className="notification-pagination">
        <button className="secondary-button" disabled={page === 0} onClick={() => setPage(current => current - 1)}>Précédent</button>
        <span>Page {page + 1} sur {data.totalPages}</span>
        <button className="secondary-button" disabled={page + 1 >= data.totalPages}
          onClick={() => setPage(current => current + 1)}>Suivant</button>
      </div>}
    </section>
  </>
}

function GlobalSearch() {
  const { query, setQuery } = useGlobalSearch()
  const navigate = useNavigate()
  const [results, setResults] = useState<SearchResponse | null>(null)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setResults(null)
      setLoading(false)
      setError('')
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setLoading(true)
      setError('')
      try {
        const response = await api.get<SearchResponse>('/api/search', {
          params: { q: trimmed }, signal: controller.signal,
        })
        setResults(response.data)
      } catch (requestError) {
        if (!controller.signal.aborted) setError(apiError(requestError, 'La recherche est indisponible.'))
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 350)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  useEffect(() => {
    if (!open) return
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  const groups = [
    { label: 'Utilisateurs', items: results?.users ?? [] },
    { label: 'Projets', items: results?.projects ?? [] },
    { label: 'Tâches', items: results?.tasks ?? [] },
    { label: 'Membres', items: results?.members ?? [] },
  ]
  const hasResults = groups.some(group => group.items.length > 0)

  function showAll() {
    if (query.trim().length < 2) return
    setOpen(false)
    navigate(`/search?q=${encodeURIComponent(query.trim())}`)
  }

  return <div className="search global-search" ref={containerRef}>
    <Search size={17} />
    <input value={query} onFocus={() => setOpen(query.trim().length >= 2)}
      onChange={event => { setQuery(event.target.value); setOpen(event.target.value.trim().length >= 2) }}
      onKeyDown={event => {
        if (event.key === 'Escape') setOpen(false)
        if (event.key === 'Enter') { event.preventDefault(); showAll() }
      }}
      placeholder="Rechercher partout" aria-label="Recherche globale" aria-expanded={open}
      aria-controls="global-search-results" />
    {query && <button className="search-clear" aria-label="Effacer la recherche"
      onClick={() => { setQuery(''); setResults(null); setOpen(false) }}><X size={15} /></button>}
    {open && <div className="global-search-popover" id="global-search-results" role="listbox">
      {loading && <p className="search-state">Recherche en cours…</p>}
      {!loading && error && <p className="search-state error" role="alert">{error}</p>}
      {!loading && !error && results && !hasResults && <p className="search-state">Aucun résultat trouvé.</p>}
      {!loading && !error && groups.map(group => group.items.length > 0 && <section className="search-result-group" key={group.label}>
        <strong>{group.label}</strong>
        {group.items.slice(0, 3).map(item => <Link key={`${item.category}-${item.id}-${item.projectId ?? ''}`}
          role="option" to={item.href} onClick={() => setOpen(false)}>
          <span>{item.title}<small>{item.subtitle}</small></span><small>{item.extra || item.category}</small>
        </Link>)}
      </section>)}
      <button className="search-all-results" onClick={showAll}>Afficher tous les résultats</button>
    </div>}
  </div>
}

function SearchResults() {
  const location = useLocation()
  const query = new URLSearchParams(location.search).get('q') || ''
  const [results, setResults] = useState<SearchResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    api.get<SearchResponse>('/api/search', { params: { q: query }, signal: controller.signal })
      .then(response => setResults(response.data))
      .catch(requestError => {
        if (!controller.signal.aborted) setError(apiError(requestError, 'Impossible de charger les résultats.'))
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [query])

  const groups = [
    { label: 'Utilisateurs', items: results?.users ?? [] },
    { label: 'Projets', items: results?.projects ?? [] },
    { label: 'Tâches', items: results?.tasks ?? [] },
    { label: 'Membres', items: results?.members ?? [] },
  ]
  const total = groups.reduce((count, group) => count + group.items.length, 0)

  return <>
    <div className="page-heading"><div><h1>Résultats de recherche</h1><p>Recherche pour « {query} ».</p></div></div>
    {error && <div className="error" role="alert">{error}</div>}
    {loading ? <div className="loading">Recherche en cours…</div>
      : total === 0 ? <section className="panel empty">Aucun résultat trouvé.</section>
        : <div className="search-results-grid">{groups.filter(group => group.items.length > 0).map(group =>
          <section className="panel search-results-section" key={group.label}>
            <div className="panel-title"><h2>{group.label}</h2><small>{group.items.length} résultat(s)</small></div>
            {group.items.map(item => <Link className="search-result-row" to={item.href}
              key={`${item.category}-${item.id}-${item.projectId ?? ''}`}>
              <span><strong>{item.title}</strong><small>{item.subtitle}</small></span>
              <span className="search-result-meta">{item.extra || item.category}</span>
            </Link>)}
          </section>)}</div>}
  </>
}

function Shell({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const user = storedUser()
  const currentPath = location.pathname.startsWith('/projects') ? '/projects' : location.pathname
  const navItems = user.role === 'ADMIN'
    ? [...nav, ['Utilisateurs', '/admin/users', 'user-admin'] as const]
    : nav
  const pageTitle = currentPath === '/notifications' ? 'Notifications'
    : currentPath === '/search' ? 'Recherche'
      : navItems.find(item => item[1] === currentPath)?.[0]

  useEffect(() => {
    const search = new URLSearchParams(location.search).get('search')
      || (location.pathname === '/search' ? new URLSearchParams(location.search).get('q') : null)
    setQuery(search || '')
  }, [location.pathname, location.search])

  return (
    <SearchContext.Provider value={{ query, setQuery }}>
      <div className="app-shell">
        <aside className="sidebar">
          <div className="brand"><span className="brand-mark">G</span><strong>GestionPro</strong></div>
          <nav>{navItems.map(([label, path, key], index) => {
            const Icon = key === 'user-admin' ? Users : icons[index]
            return <Link key={key} title={label} aria-current={currentPath === path ? 'page' : undefined}
              className={currentPath === path ? 'active' : ''} to={path}><Icon size={19} />{label}</Link>
          })}</nav>
          <button className="logout" onClick={() => {
            localStorage.removeItem('gestionpro_token')
            localStorage.removeItem('gestionpro_user')
            navigate('/login')
          }}><LogOut size={19} />Déconnexion</button>
        </aside>
        <main>
          <header className="topbar">
            <div><strong key={currentPath}>{pageTitle || 'GestionPro'}</strong></div>
            <div className="top-actions">
              <GlobalSearch />
              <NotificationCenter userId={user.id} />
              <div className="avatar">{user.prenom?.[0]}{user.nom?.[0]}</div>
              <div className="identity"><strong>{user.prenom} {user.nom}</strong><small>{user.role}</small></div>
            </div>
          </header>
          <div className="content">{children}</div>
        </main>
      </div>
    </SearchContext.Provider>
  )
}

function Login() {
  const navigate = useNavigate()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError('')
    const form = new FormData(event.currentTarget)
    try {
      const payload = {
        email: String(form.get('email')),
        password: String(form.get('password')),
      }
      const response = mode === 'login'
        ? await api.post('/api/auth/login', payload)
        : await api.post('/api/auth/register', {
          ...payload,
          nom: String(form.get('nom')),
          prenom: String(form.get('prenom')),
          telephone: String(form.get('telephone') || ''),
        })
      localStorage.setItem('gestionpro_token', response.data.token)
      localStorage.setItem('gestionpro_user', JSON.stringify(response.data.user))
      navigate('/')
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de vous connecter. Vérifiez vos informations.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page"><div className="auth-card">
      <div className="brand auth-brand"><span className="brand-mark">G</span><strong>GestionPro</strong></div>
      <h1>{mode === 'login' ? 'Connexion' : 'Créer un compte'}</h1>
      <p>{mode === 'login' ? 'Accédez à votre espace de travail' : 'Rejoignez votre organisation'}</p>
      <form onSubmit={submit}>
        {mode === 'register' && <>
          <label>Prénom</label><input name="prenom" autoComplete="given-name" required />
          <label>Nom</label><input name="nom" autoComplete="family-name" required />
          <label>Téléphone (facultatif)</label><input name="telephone" autoComplete="tel" />
        </>}
        <label>Adresse e-mail</label><input name="email" type="email" autoComplete="email" placeholder="nom@entreprise.fr" required />
        <label>Mot de passe</label><input name="password" type="password" minLength={6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required />
        {error && <div className="error" role="alert">{error}</div>}
        <button className="primary" disabled={loading}>{loading ? 'Connexion…' : mode === 'login' ? 'Se connecter' : 'Créer mon compte'}</button>
      </form>
      <button className="text-button" onClick={() => { setError(''); setMode(mode === 'login' ? 'register' : 'login') }}>
        {mode === 'login' ? 'Créer un compte' : 'Déjà inscrit ? Se connecter'}
      </button>
    </div></div>
  )
}

function Protected({ children }: { children: React.ReactNode }) {
  return localStorage.getItem('gestionpro_token') ? <Shell>{children}</Shell> : <Navigate to="/login" />
}

function Dashboard() {
  return storedUser().role === 'ADMIN' ? <AdminDashboard /> : <MemberDashboard />
}

function AdminDashboard() {
  const [users, setUsers] = useState<User[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [membershipCount, setMembershipCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [userResponse, projectResponse, taskResponse] = await Promise.all([
          api.get<User[]>('/api/users'),
          api.get<Project[]>('/api/projects'),
          api.get<Task[]>('/api/tasks'),
        ])
        const membershipResponses = await Promise.all(projectResponse.data.map(project =>
          api.get<ProjectMember[]>(`/api/projects/${project.id}/members`)))
        if (!active) return
        setUsers(userResponse.data)
        setProjects(projectResponse.data)
        setTasks(taskResponse.data)
        setMembershipCount(membershipResponses.reduce((total, response) => total + response.data.length, 0))
      } catch (requestError) {
        if (active) setError(apiError(requestError, 'Impossible de charger les statistiques globales.'))
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [])

  if (loading) return <div className="loading">Chargement des statistiques globales…</div>

  const now = new Date()
  const creationDatesAvailable = users.every(user => Boolean(user.dateCreation))
    && projects.every(project => Boolean(project.dateCreation))
  const monthlyActivity = creationDatesAvailable ? Array.from({ length: 6 }, (_, index) => {
    const month = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1)
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + 1, 1)
    const inMonth = (date: string | undefined) => {
      if (!date) return false
      const value = new Date(date)
      return value >= month && value < nextMonth
    }
    return {
      name: month.toLocaleDateString('fr-FR', { month: 'short' }),
      utilisateurs: users.filter(user => inMonth(user.dateCreation)).length,
      projets: projects.filter(project => inMonth(project.dateCreation)).length,
    }
  }) : []
  const activeUsers = users.filter(user => user.actif).length
  const inactiveUsers = users.length - activeUsers
  const newUsers = creationDatesAvailable
    ? users.filter(user => user.dateCreation && new Date(user.dateCreation) >= new Date(now.getTime() - 30 * 86400000)).length
    : null
  const projectOverdue = projects.filter(project => project.dateFin
    && new Date(`${project.dateFin}T00:00:00`) < new Date(now.getFullYear(), now.getMonth(), now.getDate())
    && !['TERMINE', 'ANNULE'].includes(project.statut)).length
  const taskStatusCounts = [
    { name: 'À faire', value: tasks.filter(task => taskStatus(task) === 'TODO').length, color: '#6911D8' },
    { name: 'En cours', value: tasks.filter(task => taskStatus(task) === 'IN_PROGRESS').length, color: '#329EF4' },
    { name: 'En révision', value: tasks.filter(task => taskStatus(task) === 'IN_REVIEW').length, color: '#F58220' },
    { name: 'Terminées', value: tasks.filter(task => taskStatus(task) === 'DONE').length, color: '#10B981' },
    { name: 'Bloquées', value: tasks.filter(task => taskStatus(task) === 'BLOCKED').length, color: '#E53935' },
  ]
  const projectStatusCounts = [
    { name: 'Planifiés', value: projects.filter(project => project.statut === 'PLANIFIE').length, color: '#6911D8' },
    { name: 'En cours', value: projects.filter(project => project.statut === 'EN_COURS').length, color: '#329EF4' },
    { name: 'En pause', value: projects.filter(project => project.statut === 'EN_PAUSE').length, color: '#F58220' },
    { name: 'Terminés', value: projects.filter(project => project.statut === 'TERMINE').length, color: '#10B981' },
    { name: 'Annulés', value: projects.filter(project => project.statut === 'ANNULE').length, color: '#E53935' },
  ]
  const taskDatesAvailable = tasks.every(task => Boolean(task.updatedAt || task.createdAt))
  const recentTaskActivity = taskDatesAvailable ? [...tasks].sort((left, right) =>
    (right.updatedAt || right.createdAt || '').localeCompare(left.updatedAt || left.createdAt || '')).slice(0, 6) : []
  const averageProgress = projects.length
    ? Math.round(projects.reduce((sum, project) => sum + (project.progress || 0), 0) / projects.length)
    : 0
  const stats = [
    { label: 'Utilisateurs', value: users.length, note: `${activeUsers} actifs · ${inactiveUsers} désactivés`, Icon: Users, tone: 'violet' },
    { label: 'Nouveaux (30 jours)', value: newUsers ?? '—', note: newUsers === null ? 'Date de création indisponible' : 'Comptes créés récemment', Icon: UserPlus, tone: 'cyan' },
    { label: 'Chefs de projet', value: users.filter(user => user.role === 'CHEF_PROJET').length, note: 'Comptes responsables', Icon: Shield, tone: 'orange' },
    { label: 'Membres', value: users.filter(user => user.role === 'MEMBRE').length, note: 'Rôle membre', Icon: Users, tone: 'green' },
    { label: 'Projets', value: projects.length, note: `${projectOverdue} en retard`, Icon: Briefcase, tone: 'violet' },
    { label: 'En cours / terminés', value: `${projects.filter(project => project.statut === 'EN_COURS').length} / ${projects.filter(project => project.statut === 'TERMINE').length}`, note: 'Projets', Icon: FolderKanban, tone: 'cyan' },
    { label: 'Tâches', value: tasks.length, note: `${taskStatusCounts.find(item => item.name === 'Terminées')?.value || 0} terminées`, Icon: ListTodo, tone: 'violet' },
    { label: 'Tâches en cours', value: taskStatusCounts.find(item => item.name === 'En cours')?.value || 0, note: `${taskStatusCounts.find(item => item.name === 'À faire')?.value || 0} en attente`, Icon: Clock3, tone: 'orange' },
    { label: 'Affectations', value: membershipCount, note: 'Membres associés aux projets', Icon: Users, tone: 'green' },
    { label: 'Progression moyenne', value: `${averageProgress}%`, note: 'Calculée depuis les projets', Icon: CheckCircle2, tone: 'cyan' },
  ]

  return <>
    <div className="page-heading">
      <div><h1>Administration globale</h1><p>Indicateurs consolidés depuis les services GestionPro.</p></div>
      <Link className="primary" to="/admin/users"><Users size={16} />Gérer les utilisateurs</Link>
    </div>
    {error && <div className="error" role="alert">{error}</div>}
    <div className="stats-grid admin-dashboard-stats">
      {stats.map(({ label, value, note, Icon, tone }, index) => <div className="stat-card dashboard-stat"
        key={label} style={{ animationDelay: `${index * 35}ms` }}>
        <div className={`stat-icon ${tone}`}><Icon size={20} /></div>
        <div className="dashboard-stat-copy"><span>{label}</span><strong>{value}</strong><small>{note}</small></div>
      </div>)}
    </div>
    <div className="dashboard-grid admin-dashboard-grid">
      <section className="panel dashboard-panel history-panel">
        <div className="panel-title"><div><h2>Évolution des utilisateurs et projets</h2><small>{creationDatesAvailable ? 'Créations enregistrées par mois' : 'Dates de création indisponibles dans les API actuelles'}</small></div></div>
        <div className="chart"><ResponsiveContainer><BarChart data={monthlyActivity}>
          <XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip />
          <Bar dataKey="utilisateurs" name="Utilisateurs" fill="#6911D8" radius={[5, 5, 0, 0]} />
          <Bar dataKey="projets" name="Projets" fill="#329EF4" radius={[5, 5, 0, 0]} />
        </BarChart></ResponsiveContainer></div>
      </section>
      <section className="panel dashboard-panel project-status-panel">
        <div className="panel-title"><div><h2>Projets par statut</h2><small>{projects.length} projets accessibles à l’ADMIN</small></div></div>
        <div className="chart"><ResponsiveContainer><PieChart>
          <Pie data={projectStatusCounts} dataKey="value" nameKey="name" innerRadius={45} outerRadius={76} paddingAngle={3}>
            {projectStatusCounts.map(item => <Cell key={item.name} fill={item.color} />)}
          </Pie><Tooltip />
        </PieChart></ResponsiveContainer></div>
        <div className="status-legend">{projectStatusCounts.map(item => <div key={item.name}>
          <span className="status-dot" style={{ background: item.color }} />{item.name}<strong>{item.value}</strong>
        </div>)}</div>
      </section>
      <section className="panel dashboard-panel analytics-panel">
        <div className="panel-title"><div><h2>Tâches par statut</h2><small>État actuel des tâches</small></div><Link to="/tasks">Voir les tâches</Link></div>
        <div className="chart task-status-chart"><ResponsiveContainer><BarChart data={taskStatusCounts}>
          <XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip />
          <Bar dataKey="value" name="Tâches" radius={[5, 5, 0, 0]}>
            {taskStatusCounts.map(item => <Cell key={item.name} fill={item.color} />)}
          </Bar>
        </BarChart></ResponsiveContainer></div>
        <div className="status-legend admin-task-legend">{taskStatusCounts.map(item => <div key={item.name}>
          <span className="status-dot" style={{ background: item.color }} />{item.name}<strong>{item.value}</strong>
        </div>)}</div>
      </section>
      <section className="panel dashboard-panel analytics-panel">
        <div className="panel-title"><div><h2>Progression des projets</h2><small>Moyenne globale : {averageProgress}%</small></div><Link to="/projects">Tous les projets</Link></div>
        <div className="project-analytics-list">
          {[...projects].sort((left, right) => (right.progress || 0) - (left.progress || 0)).slice(0, 6).map(project =>
            <div className="project-analytics-row" key={project.id}>
              <div className="project-analytics-name"><strong>{project.nom}</strong><small>{project.statut.replace(/_/g, ' ')}</small></div>
              <div className="project-analytics-progress"><span>{Math.round(project.progress || 0)}%</span><div className="progress"><span style={{ width: `${project.progress || 0}%` }} /></div></div>
            </div>)}
          {!projects.length && <div className="empty">Aucun projet enregistré.</div>}
        </div>
      </section>
      <section className="panel dashboard-panel history-panel admin-activity-panel">
        <div className="panel-title"><div><h2>Activité récente des tâches</h2><small>{taskDatesAvailable ? 'Modifications issues des données de tâches' : 'Dates de modification indisponibles dans l’API actuelle'}</small></div></div>
        <div className="reminder-list">
          {recentTaskActivity.map(task => <div className="reminder-row" key={task.id}>
            <span className="reminder-marker" />
            <div><strong>{task.titre}</strong><small>{taskStatus(task).replace(/_/g, ' ')} · {projects.find(project => project.id === task.projectId)?.nom || 'Projet'}</small></div>
            <time>{task.updatedAt ? formatNotificationDate(task.updatedAt) : '—'}</time>
          </div>)}
          {!recentTaskActivity.length && <div className="empty">{tasks.length
            ? 'Les dates de modification ne sont pas fournies par le service des tâches.'
            : 'Aucune tâche à afficher.'}</div>}
        </div>
      </section>
    </div>
  </>
}

function MemberDashboard() {
  const [projects, setProjects] = useState<Project[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [users, setUsers] = useState<UserOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const { query } = useGlobalSearch()

  useEffect(() => {
    Promise.all([
      api.get<Project[]>('/api/projects'),
      api.get<Task[]>('/api/tasks'),
      api.get<UserOption[]>('/api/users/options'),
    ])
      .then(([projectResponse, taskResponse, userResponse]) => {
        setProjects(projectResponse.data)
        setTasks(taskResponse.data)
        setUsers(userResponse.data)
      })
      .catch(requestError => setError(apiError(requestError, 'Impossible de charger le tableau de bord.')))
      .finally(() => setLoading(false))
  }, [])

  const visibleProjects = projects.filter(project => project.nom.toLowerCase().includes(query.toLowerCase()))
  const visibleTasks = tasks.filter(task =>
    `${task.titre} ${task.description || ''}`.toLowerCase().includes(query.toLowerCase()))
  const complete = tasks.filter(task => taskStatus(task) === 'DONE').length
  const inProgressTasks = tasks.filter(task => taskStatus(task) === 'IN_PROGRESS').length
  const pendingTasks = tasks.filter(task => taskStatus(task) === 'TODO').length
  const overdue = tasks.filter(task => task.dateEcheance
    && new Date(`${task.dateEcheance}T00:00:00`) < new Date(new Date().setHours(0, 0, 0, 0))
    && taskStatus(task) !== 'DONE').length
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const overdueProjects = projects.filter(project => project.dateFin
    && new Date(`${project.dateFin}T00:00:00`) < today
    && !['TERMINE', 'ANNULE'].includes(project.statut)).length
  const averageProjectProgress = projects.length
    ? Math.round(projects.reduce((sum, project) => sum + (project.progress || 0), 0) / projects.length)
    : 0
  const activeUsers = users.filter(member => member.actif !== false).length
  const tasksByStatus = [
    { label: 'À faire', count: pendingTasks, color: '#6911D8' },
    { label: 'En cours', count: inProgressTasks, color: '#329EF4' },
    { label: 'En révision', count: tasks.filter(task => taskStatus(task) === 'IN_REVIEW').length, color: '#F58220' },
    { label: 'Terminées', count: complete, color: '#10B981' },
    { label: 'Bloquées', count: tasks.filter(task => taskStatus(task) === 'BLOCKED').length, color: '#E53935' },
  ]
  const upcomingTasks = visibleTasks.filter(task => task.dateEcheance && taskStatus(task) !== 'DONE')
    .sort((left, right) => left.dateEcheance.localeCompare(right.dateEcheance))
    .slice(0, 4)
  const projectSummary = [
    { label: 'Terminés', value: projects.filter(project => project.statut === 'TERMINE').length, color: 'green' },
    { label: 'En cours', value: projects.filter(project => project.statut === 'EN_COURS').length, color: 'cyan' },
    { label: 'À démarrer', value: projects.filter(project => project.statut === 'PLANIFIE').length, color: 'violet' },
    { label: 'En pause', value: projects.filter(project => project.statut === 'EN_PAUSE').length, color: 'orange' },
    { label: 'Annulés', value: projects.filter(project => project.statut === 'ANNULE').length, color: 'red' },
  ]
  const completedPercentage = tasks.length ? Math.round((complete / tasks.length) * 100) : 0

  if (loading) return <div className="loading">Chargement du tableau de bord…</div>
  return <>
    <div className="page-heading">
      <div><h1>Tableau de bord</h1><p>Gardez vos projets, votre équipe et vos échéances sous contrôle.</p></div>
      <Link className="primary" to="/projects"><Plus size={17} />Ajouter un projet</Link>
    </div>
    {error && <div className="error" role="alert">{error}</div>}
    <div className="stats-grid dashboard-stats">
      {[
        { label: 'Projets totaux', value: projects.length, Icon: Briefcase, color: 'violet', note: 'Accessibles dans votre espace' },
        { label: 'Projets en cours', value: projects.filter(project => project.statut === 'EN_COURS').length, Icon: FolderKanban, color: 'cyan', note: 'Actuellement actifs' },
        { label: 'Projets terminés', value: projects.filter(project => project.statut === 'TERMINE').length, Icon: CheckCircle2, color: 'green', note: 'Livrés avec succès' },
        { label: 'Projets en retard', value: overdueProjects, Icon: Clock3, color: 'orange', note: 'Date de fin dépassée' },
        { label: 'Utilisateurs', value: users.length, Icon: Users, color: 'cyan', note: `${activeUsers} comptes actifs` },
        { label: 'Tâches totales', value: tasks.length, Icon: ListTodo, color: 'violet', note: 'Dans vos projets' },
        { label: 'Tâches en cours', value: inProgressTasks, Icon: Clock3, color: 'orange', note: 'À suivre par l’équipe' },
        { label: 'Tâches en retard', value: overdue, Icon: Clock3, color: 'red', note: 'Échéance dépassée' },
        { label: 'Progression moyenne', value: `${averageProjectProgress}%`, Icon: BarChart3, color: 'green', note: 'Calculée depuis les tâches' },
      ].map(({ label, value, Icon, color, note }, index) => <div className={`stat-card dashboard-stat ${index === 0 ? 'featured' : ''}`} key={label}
        style={{ animationDelay: `${index * 45}ms` }}>
        <div className={`stat-icon ${color}`}><Icon size={21} /></div>
        <div className="dashboard-stat-copy"><span>{label}</span><strong>{value}</strong><small>{note}</small></div>
      </div>)}
    </div>
    <div className="dashboard-grid">
      <section className="panel dashboard-panel history-panel">
        <div className="panel-title"><div><h2>Tâches par statut</h2><small>Répartition calculée depuis les tâches accessibles</small></div></div>
        <div className="chart"><ResponsiveContainer><BarChart data={tasksByStatus}>
          <XAxis dataKey="label" /><YAxis allowDecimals={false} /><Tooltip />
          <Bar dataKey="count" name="Tâches" radius={[6, 6, 0, 0]}>
            {tasksByStatus.map(item => <Cell key={item.label} fill={item.color} />)}
          </Bar>
        </BarChart></ResponsiveContainer></div>
      </section>
      <section className="panel dashboard-panel project-status-panel">
        <div className="panel-title"><div><h2>Statut des projets</h2><small>Répartition de votre portefeuille</small></div></div>
        <div className="chart"><ResponsiveContainer><PieChart>
          <Pie data={projectSummary} dataKey="value" nameKey="label" innerRadius={48} outerRadius={78} paddingAngle={4}>
            {projectSummary.map((item, index) => <Cell key={item.label} fill={['#10B981', '#329EF4', '#6911D8', '#F58220', '#E53935'][index]} />)}
          </Pie><Tooltip />
        </PieChart></ResponsiveContainer></div>
        <div className="status-legend">{projectSummary.map(item => <div key={item.label}>
          <span className={`status-dot ${item.color}`} />{item.label}<strong>{item.value}</strong>
        </div>)}</div>
      </section>
      <section className="panel dashboard-panel collaboration-panel">
        <div className="panel-title"><div><h2>Collaboration d’équipe</h2><small>Les membres de votre espace</small></div><Link to="/team">Voir l’équipe</Link></div>
        <div className="collaboration-list">
          {users.slice(0, 5).map((member, index) => <div className="collaboration-member" key={member.id}
            style={{ animationDelay: `${index * 45}ms` }}>
            <span className="avatar small">{member.prenom[0]}{member.nom[0]}<i className={`member-status ${member.actif ? 'online' : ''}`} /></span>
            <div className="collaboration-identity"><strong>{member.prenom} {member.nom}</strong><small>{member.actif ? 'Membre actif' : 'Compte inactif'}</small></div>
            <span className={`member-state ${member.actif ? 'active' : ''}`}>{member.actif ? 'Actif' : 'Inactif'}</span>
          </div>)}
          {!users.length && <div className="empty">Aucun membre à afficher.</div>}
        </div>
      </section>
      <section className="panel dashboard-panel analytics-panel">
        <div className="panel-title"><div><h2>Analyse des projets</h2><small>Progression de vos projets récents</small></div><Link to="/projects">Voir tout</Link></div>
        <div className="project-analytics-list">
          {visibleProjects.slice(0, 5).map((project, index) => <div className="project-analytics-row" key={project.id}
            style={{ animationDelay: `${index * 45}ms` }}>
            <div className="project-analytics-name"><strong>{project.nom}</strong><small>{project.statut.replace(/_/g, ' ')}</small></div>
            <div className="project-analytics-progress"><span>{project.progress || 0}%</span><div className="progress"><span style={{ width: `${project.progress || 0}%` }} /></div></div>
          </div>)}
          {!visibleProjects.length && <div className="empty">Aucun projet correspondant.</div>}
        </div>
      </section>
      <section className="panel dashboard-panel summary-panel">
        <div className="panel-title"><div><h2>Résumé des tâches</h2><small>Vue rapide de l’avancement</small></div></div>
        <div className="summary-completion"><strong>{completedPercentage}%</strong><span>terminées</span></div>
        <div className="progress summary-progress"><span style={{ width: `${completedPercentage}%` }} /></div>
        <div className="summary-stats">
          <div><span>Total</span><strong>{tasks.length}</strong></div>
          <div><span>Terminées</span><strong>{complete}</strong></div>
          <div><span>En cours</span><strong>{inProgressTasks}</strong></div>
          <div><span>À faire</span><strong className={pendingTasks ? 'warning-text' : ''}>{pendingTasks}</strong></div>
        </div>
      </section>
      <section className="panel dashboard-panel reminders-panel">
        <div className="panel-title"><div><h2>Prochaines échéances</h2><small>Restez à jour sur vos tâches</small></div><Link to="/calendar">Calendrier</Link></div>
        <div className="reminder-list">
          {upcomingTasks.map((task, index) => {
            const due = new Date(`${task.dateEcheance}T00:00:00`)
            const daysAway = Math.ceil((due.getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000)
            return <div className="reminder-row" key={task.id} style={{ animationDelay: `${index * 45}ms` }}>
              <span className={`reminder-marker ${daysAway < 0 ? 'late' : daysAway <= 3 ? 'soon' : ''}`} />
              <div><strong>{task.titre}</strong><small>{projects.find(project => project.id === task.projectId)?.nom || 'Projet'}</small></div>
              <time className={daysAway < 0 ? 'late' : daysAway <= 3 ? 'soon' : ''}>{due.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</time>
            </div>
          })}
          {!upcomingTasks.length && <div className="empty">Aucune échéance à venir.</div>}
        </div>
      </section>
    </div>
  </>
}

function Projects() {
  const [projects, setProjects] = useState<Project[]>([])
  const [memberships, setMemberships] = useState<ProjectMember[]>([])
  const [users, setUsers] = useState<UserOption[]>([])
  const [editing, setEditing] = useState<Project | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { query } = useGlobalSearch()
  const user = storedUser()

  async function load() {
    setError('')
    try {
      const [projectResponse, membershipResponse, userResponse] = await Promise.all([
        api.get<Project[]>('/api/projects'),
        user.id ? api.get<ProjectMember[]>(`/api/members/${user.id}/projects`) : Promise.resolve({ data: [] as ProjectMember[] }),
        user.role === 'ADMIN' ? api.get<UserOption[]>('/api/users/options') : Promise.resolve({ data: [] as UserOption[] }),
      ])
      setProjects(projectResponse.data)
      setMemberships(membershipResponse.data)
      setUsers(userResponse.data)
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de charger les projets.'))
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { void load() }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const payload = {
      nom: String(form.get('nom')),
      description: String(form.get('description')),
      dateDebut: String(form.get('dateDebut')),
      dateFin: String(form.get('dateFin')),
      statut: String(form.get('statut')),
      ownerId: Number(form.get('ownerId')),
    }
    if (!payload.ownerId || !Number.isInteger(payload.ownerId)) {
      setError('Sélectionnez un responsable de projet valide.')
      return
    }
    setSaving(true)
    setError('')
    try {
      if (editing) await api.put(`/api/projects/${editing.id}`, payload)
      else await api.post('/api/projects', payload)
      setShowForm(false)
      setEditing(null)
      await load()
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible d’enregistrer le projet.'))
    } finally {
      setSaving(false)
    }
  }

  async function remove(project: Project) {
    if (!window.confirm(`Annuler le projet « ${project.nom} » ? Les tâches et les membres seront conservés.`)) return
    try {
      await api.delete(`/api/projects/${project.id}`)
      await load()
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de supprimer le projet.'))
    }
  }

  function openEdit(project: Project) {
    setEditing(project)
    setShowForm(true)
  }

  const visibleProjects = projects.filter(project =>
    `${project.nom} ${project.description || ''}`.toLowerCase().includes(query.toLowerCase()))
  const canCreateProjects = user.role === 'ADMIN' || user.role === 'CHEF_PROJET'

  return <>
    <div className="page-heading"><div><h1>Projets</h1><p>Gérez l’ensemble de vos initiatives.</p></div>
      {canCreateProjects && <button className="primary" onClick={() => { setEditing(null); setShowForm(true) }}><Plus size={17} />Nouveau projet</button>}
    </div>
    {error && <div className="error" role="alert">{error}</div>}
    {loading ? <div className="loading">Chargement des projets…</div> : <>
      <div className="cards-grid">{visibleProjects.map(project => {
        const canManage = canManageProject(project, user, memberships)
        return <article className="project-card" key={project.id}>
        <div className="card-row"><span className={`badge ${project.statut.toLowerCase()}`}>{project.statut.replace(/_/g, ' ')}</span>
          {canManage && <div className="card-actions">
            <button type="button" className="text-button" onClick={() => openEdit(project)}>Modifier</button>
            {project.statut !== 'ANNULE' && <button type="button" className="text-button" onClick={() => void remove(project)}>Annuler</button>}
          </div>}
        </div>
        <h3>{project.nom}</h3><p>{project.description || 'Aucune description'}</p>
        <Link className="project-detail-link" to={`/projects/${project.id}`}>Voir les détails</Link>
        <div className="dates"><Clock3 size={15} />{project.dateDebut} — {project.dateFin}</div>
        <div className="progress-row"><span>Progression</span><strong>{project.progress || 0}%</strong></div>
        <div className="progress"><span style={{ width: `${project.progress || 0}%` }} /></div>
      </article>
      })}</div>
      {!visibleProjects.length && <div className="empty panel">Aucun projet correspondant.</div>}
    </>}
    {showForm && <div className="modal-backdrop"><form className="modal" onSubmit={save}>
      <div className="modal-title"><h2>{editing ? 'Modifier le projet' : 'Nouveau projet'}</h2><button type="button" aria-label="Fermer" onClick={() => setShowForm(false)}><X /></button></div>
      <label>Nom du projet</label><input name="nom" defaultValue={editing?.nom} required />
      <label>Description</label><textarea name="description" defaultValue={editing?.description || ''} />
      <div className="form-grid"><div><label>Date de début</label><input name="dateDebut" type="date" defaultValue={editing?.dateDebut} required /></div>
        <div><label>Date de fin</label><input name="dateFin" type="date" defaultValue={editing?.dateFin} required /></div></div>
      <label>Statut</label><select name="statut" defaultValue={editing?.statut || 'PLANIFIE'}>
        <option value="PLANIFIE">Planifié</option><option value="EN_COURS">En cours</option>
        <option value="EN_PAUSE">En pause</option><option value="TERMINE">Terminé</option><option value="ANNULE">Annulé</option>
      </select>
      <label>Chef de projet</label>
      {user.role === 'ADMIN' ? <select name="ownerId" defaultValue={editing?.ownerId ?? user.id} required>
        {users.filter(candidate => candidate.actif !== false).map(candidate =>
          <option key={candidate.id} value={candidate.id}>{candidate.prenom} {candidate.nom}</option>)}
      </select> : <>
        <input type="hidden" name="ownerId" value={editing?.ownerId ?? user.id ?? ''} readOnly />
        <p className="form-hint">Le projet sera confié à votre compte de chef de projet.</p>
      </>}
      <div className="modal-actions"><button type="button" onClick={() => setShowForm(false)}>Annuler</button>
        <button className="primary" disabled={saving}>{saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Créer le projet'}</button></div>
    </form></div>}
  </>
}

function ProjectDetails() {
  const { id } = useParams()
  const projectId = Number(id)
  const [project, setProject] = useState<Project | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [members, setMembers] = useState<ProjectMember[]>([])
  const [users, setUsers] = useState<UserOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!Number.isInteger(projectId) || projectId < 1) {
      setError('Identifiant de projet invalide.')
      setLoading(false)
      return
    }

    Promise.all([
      api.get<Project>(`/api/projects/${projectId}`),
      api.get<Task[]>(`/api/tasks?projectId=${projectId}`),
      api.get<ProjectMember[]>(`/api/projects/${projectId}/members`),
      api.get<UserOption[]>('/api/users/options'),
    ])
      .then(([projectResponse, taskResponse, memberResponse, userResponse]) => {
        setProject(projectResponse.data)
        setTasks(taskResponse.data)
        setMembers(memberResponse.data)
        setUsers(userResponse.data)
      })
      .catch(requestError => setError(apiError(requestError, 'Impossible de charger le projet.')))
      .finally(() => setLoading(false))
  }, [projectId])

  const completedTasks = tasks.filter(task => taskStatus(task) === 'DONE').length
  const overdueTasks = tasks.filter(task => task.dateEcheance
    && new Date(`${task.dateEcheance}T00:00:00`) < new Date(new Date().setHours(0, 0, 0, 0))
    && taskStatus(task) !== 'DONE').length

  if (loading) return <div className="loading">Chargement du projet…</div>
  if (error || !project) return <>
    <div className="page-heading"><div><h1>Détail du projet</h1></div><Link className="secondary-button" to="/projects">Retour aux projets</Link></div>
    {error && <div className="error" role="alert">{error}</div>}
  </>

  const owner = users.find(candidate => candidate.id === project.ownerId)
  const progress = Math.round(project.progress || 0)

  return <>
    <div className="page-heading">
      <div><h1>{project.nom}</h1><p>{project.description || 'Aucune description disponible.'}</p></div>
      <Link className="secondary-button" to="/projects">Retour aux projets</Link>
    </div>
    <div className="project-detail-meta">
      <span className={`badge ${project.statut.toLowerCase()}`}>{project.statut.replace(/_/g, ' ')}</span>
      <span>Chef de projet : <strong>{owner ? `${owner.prenom} ${owner.nom}` : `Utilisateur #${project.ownerId}`}</strong></span>
      <span>{project.dateDebut} — {project.dateFin}</span>
    </div>
    <div className="stats-grid project-detail-stats">
      {[
        { label: 'Progression', value: `${progress}%` },
        { label: 'Membres', value: members.length },
        { label: 'Tâches', value: tasks.length },
        { label: 'Tâches terminées', value: completedTasks },
        { label: 'Tâches en retard', value: overdueTasks },
      ].map((stat, index) => <div className="stat-card project-detail-stat" key={stat.label} style={{ animationDelay: `${index * 45}ms` }}>
        <span>{stat.label}</span><strong>{stat.value}</strong>
      </div>)}
    </div>
    <div className="project-detail-grid">
      <section className="panel">
        <div className="panel-title"><div><h2>Tâches du projet</h2><small>Progression calculée sur la proportion de tâches terminées</small></div></div>
        <div className="project-detail-table"><table><thead><tr><th>Tâche</th><th>Assignée à</th><th>Priorité</th><th>Statut</th><th>Échéance</th></tr></thead>
          <tbody>{tasks.map(task => {
            const assignee = users.find(candidate => candidate.id === task.assignedUserId)
            const statusLabel = boardColumns.find(([status]) => status === taskStatus(task))?.[1] || taskStatus(task)
            return <tr key={task.id}>
              <td><strong>{task.titre}</strong><small>{task.description}</small></td>
              <td>{assignee ? `${assignee.prenom} ${assignee.nom}` : 'Non assignée'}</td>
              <td>{taskPriority(task)}</td>
              <td><span className={`badge ${boardColumns.find(([status]) => status === taskStatus(task))?.[2] || ''}`}>{statusLabel}</span></td>
              <td>{task.dateEcheance ? new Date(`${task.dateEcheance}T00:00:00`).toLocaleDateString('fr-FR') : '—'}</td>
            </tr>
          })}</tbody></table>
          {!tasks.length && <div className="empty">Aucune tâche pour ce projet.</div>}
        </div>
      </section>
      <section className="panel">
        <div className="panel-title"><div><h2>Équipe projet</h2><small>{members.length} membre(s)</small></div></div>
        <div className="project-detail-members">{members.map(member => {
          const profile = users.find(candidate => candidate.id === member.userId)
          return <div className="project-detail-member" key={member.id}>
            <span className="avatar small">{profile ? `${profile.prenom[0]}${profile.nom[0]}` : 'M'}</span>
            <div><strong>{profile ? `${profile.prenom} ${profile.nom}` : `Utilisateur #${member.userId}`}</strong>
              <small>{member.roleProjet}</small></div>
          </div>
        })}</div>
      </section>
    </div>
  </>
}

function Tasks() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [memberships, setMemberships] = useState<ProjectMember[]>([])
  const [users, setUsers] = useState<UserOption[]>([])
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([])
  const [selectedTaskProjectId, setSelectedTaskProjectId] = useState('')
  const [selectedAssigneeId, setSelectedAssigneeId] = useState('')
  const [editing, setEditing] = useState<Task | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const { query } = useGlobalSearch()
  const routeQuery = new URLSearchParams(useLocation().search).get('search') || ''
  const user = storedUser()

  async function load() {
    setError('')
    try {
      const [taskResponse, projectResponse, membershipResponse, userResponse] = await Promise.all([
        api.get<Task[]>('/api/tasks'),
        api.get<Project[]>('/api/projects'),
        user.id ? api.get<ProjectMember[]>(`/api/members/${user.id}/projects`) : Promise.resolve({ data: [] as ProjectMember[] }),
        api.get<UserOption[]>('/api/users/options'),
      ])
      setTasks(taskResponse.data)
      setProjects(projectResponse.data)
      setMemberships(membershipResponse.data)
      setUsers(userResponse.data)
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de charger les tâches et projets.'))
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { void load() }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const payload = {
      titre: String(form.get('titre')),
      description: String(form.get('description')),
      priority: String(form.get('priority')),
      status: String(form.get('status')),
      dateDebut: form.get('dateDebut') ? String(form.get('dateDebut')) : null,
      dateEcheance: form.get('dateEcheance') ? String(form.get('dateEcheance')) : null,
      pourcentageAvancement: editing?.pourcentageAvancement || 0,
      projectId: Number(form.get('projectId')),
      assignedUserId: Number(form.get('assignedUserId')) || null,
    }
    setSaving(true)
    setError('')
    try {
      if (editing) await api.put(`/api/tasks/${editing.id}`, payload)
      else await api.post('/api/tasks', payload)
      setShowForm(false)
      setEditing(null)
      await load()
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible d’enregistrer la tâche.'))
    } finally {
      setSaving(false)
    }
  }

  async function remove(task: Task) {
    if (!window.confirm(`Supprimer la tâche « ${task.titre} » ?`)) return
    try {
      await api.delete(`/api/tasks/${task.id}`)
      await load()
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de supprimer la tâche.'))
    }
  }

  async function loadProjectMembers(selectedProject: string) {
    if (!selectedProject) {
      setProjectMembers([])
      return
    }
    try {
      const response = await api.get<ProjectMember[]>(`/api/projects/${selectedProject}/members`)
      setProjectMembers(response.data)
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de charger les membres de ce projet.'))
    }
  }

  function openTaskForm(task: Task | null) {
    setEditing(task)
    setShowForm(true)
    setSelectedTaskProjectId(task ? String(task.projectId) : '')
    setSelectedAssigneeId(task?.assignedUserId ? String(task.assignedUserId) : '')
    setProjectMembers([])
    if (task) void loadProjectMembers(String(task.projectId))
  }

  const visibleTasks = tasks.filter(task => {
    const searchTerm = query || routeQuery
    const searchMatches = `${task.titre} ${task.description || ''}`.toLowerCase().includes(searchTerm.toLowerCase())
    return searchMatches
      && (!statusFilter || taskStatus(task) === statusFilter)
      && (!priorityFilter || taskPriority(task) === priorityFilter)
  })
  const manageableProjects = projects.filter(project => canManageProject(project, user, memberships))

  return <>
    <div className="page-heading"><div><h1>Tâches</h1><p>Suivez l’avancement de l’équipe.</p></div>
      {manageableProjects.length > 0 && <button className="primary" onClick={() => openTaskForm(null)}><Plus size={17} />Nouvelle tâche</button>}
    </div>
    <div className="filter-row">
      <label>Statut<select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
        <option value="">Tous les statuts</option>{taskColumns.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>Priorité<select value={priorityFilter} onChange={event => setPriorityFilter(event.target.value)}>
        <option value="">Toutes les priorités</option><option value="LOW">Basse</option><option value="MEDIUM">Moyenne</option>
        <option value="HIGH">Haute</option><option value="URGENT">Urgente</option>
      </select></label>
    </div>
    {error && <div className="error" role="alert">{error}</div>}
    {loading ? <div className="loading">Chargement des tâches…</div> : <div className="kanban">
      {taskColumns.map(([status, label]) => {
        const list = visibleTasks.filter(task => taskStatus(task) === status)
        return <section key={status} className="kanban-column">
          <div className="kanban-head"><h3>{label}</h3><span>{list.length}</span></div>
          {list.map(task => {
            const project = projects.find(candidate => candidate.id === task.projectId)
            const canManage = project ? canManageProject(project, user, memberships) : false
            return <article className="task-card" key={task.id}>
              <div className="card-row"><div className={`priority ${taskPriority(task).toLowerCase()}`}>{taskPriority(task)}</div>
                {canManage && <div className="card-actions"><button type="button" className="text-button" onClick={() => openTaskForm(task)}>Modifier</button>
                  <button type="button" className="icon-button" aria-label={`Supprimer ${task.titre}`} onClick={() => void remove(task)}><Trash2 size={15} /></button></div>}
              </div>
              <h4>{task.titre}</h4><p>{task.description}</p>
              <div className="task-meta"><span><CalendarDays size={14} />{task.dateEcheance || 'Sans échéance'}</span></div>
              <div className="task-meta">{project?.nom || `Projet #${task.projectId}`}</div>
            </article>
          })}
          {!list.length && <div className="kanban-empty">Aucune tâche</div>}
        </section>
      })}
    </div>}
    {showForm && <div className="modal-backdrop"><form className="modal" onSubmit={save}>
      <div className="modal-title"><h2>{editing ? 'Modifier la tâche' : 'Nouvelle tâche'}</h2>
        <button type="button" aria-label="Fermer" onClick={() => setShowForm(false)}><X /></button></div>
      <label>Titre</label><input name="titre" defaultValue={editing?.titre} required />
      <label>Description</label><textarea name="description" defaultValue={editing?.description || ''} />
      <div className="form-grid"><div><label>Projet</label><select name="projectId" value={selectedTaskProjectId} required onChange={event => {
        setSelectedTaskProjectId(event.target.value)
        setSelectedAssigneeId('')
        void loadProjectMembers(event.target.value)
      }}>
        <option value="">Sélectionner</option>{manageableProjects.map(project => <option key={project.id} value={project.id}>{project.nom}</option>)}
      </select></div><div><label>Priorité</label><select name="priority" defaultValue={editing ? taskPriority(editing) : 'MEDIUM'}>
        <option value="LOW">Basse</option><option value="MEDIUM">Moyenne</option><option value="HIGH">Haute</option><option value="URGENT">Urgente</option>
      </select></div></div>
      <div className="form-grid"><div><label>Date de début</label><input type="date" name="dateDebut" defaultValue={editing?.dateDebut || ''} /></div>
        <div><label>Échéance</label><input type="date" name="dateEcheance" defaultValue={editing?.dateEcheance || ''} /></div></div>
      <label>Statut</label><select name="status" defaultValue={editing ? taskStatus(editing) : 'TODO'}>
        {taskColumns.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <label>Assignée à</label><select name="assignedUserId" value={selectedAssigneeId} onChange={event => setSelectedAssigneeId(event.target.value)}>
        <option value="">Non assignée</option>
        {users.filter(candidate => candidate.actif !== false
          && (candidate.id === projects.find(project => project.id === Number(selectedTaskProjectId))?.ownerId
            || projectMembers.some(member => member.userId === candidate.id)))
          .map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.prenom} {candidate.nom}</option>)}
      </select>
      <div className="modal-actions"><button type="button" onClick={() => setShowForm(false)}>Annuler</button>
        <button className="primary" disabled={saving}>{saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Créer la tâche'}</button></div>
    </form></div>}
  </>
}

function Board() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [users, setUsers] = useState<UserOption[]>([])
  const [memberships, setMemberships] = useState<ProjectMember[]>([])
  const [projectFilter, setProjectFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [draggedTaskId, setDraggedTaskId] = useState<number | null>(null)
  const [dragOverStatus, setDragOverStatus] = useState('')
  const [updatingTaskId, setUpdatingTaskId] = useState<number | null>(null)
  const { query } = useGlobalSearch()
  const currentUser = storedUser()

  async function load() {
    setError('')
    try {
      const [taskResponse, projectResponse, userResponse, membershipResponse] = await Promise.all([
        api.get<Task[]>('/api/tasks'),
        api.get<Project[]>('/api/projects'),
        api.get<UserOption[]>('/api/users/options'),
        currentUser.id
          ? api.get<ProjectMember[]>(`/api/members/${currentUser.id}/projects`)
          : Promise.resolve({ data: [] as ProjectMember[] }),
      ])
      setTasks(taskResponse.data)
      setProjects(projectResponse.data)
      setUsers(userResponse.data)
      setMemberships(membershipResponse.data)
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de charger le Board.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  async function moveTask(taskId: number, status: string) {
    const task = tasks.find(candidate => candidate.id === taskId)
    setDraggedTaskId(null)
    setDragOverStatus('')
    if (!task || taskStatus(task) === status) return

    setUpdatingTaskId(taskId)
    setError('')
    try {
      const response = await api.patch<Task>(`/api/tasks/${taskId}/status`, { status })
      setTasks(current => current.map(candidate => candidate.id === taskId
        ? { ...candidate, ...response.data }
        : candidate))
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de déplacer cette tâche.'))
    } finally {
      setUpdatingTaskId(null)
    }
  }

  const visibleTasks = tasks.filter(task =>
    (!projectFilter || String(task.projectId) === projectFilter)
    && `${task.titre} ${task.description || ''}`.toLowerCase().includes(query.toLowerCase()))

  return <>
    <div className="page-heading">
      <div><h1>Board</h1><p>Visualisez et faites avancer les tâches par statut.</p></div>
      <Link className="primary" to="/tasks"><ListTodo size={17} />Gérer les tâches</Link>
    </div>
    <div className="filter-row board-filters"><label>Projet
      <select value={projectFilter} onChange={event => setProjectFilter(event.target.value)}>
        <option value="">Tous les projets</option>
        {projects.map(project => <option key={project.id} value={project.id}>{project.nom}</option>)}
      </select>
    </label></div>
    {error && <div className="error" role="alert">{error}</div>}
    {loading ? <div className="loading">Chargement du Board…</div> : <div className="board-grid">
      {boardColumns.map(([status, label, tone]) => {
        const columnTasks = visibleTasks.filter(task => taskStatus(task) === status)
        return <section key={status} className={`board-column ${dragOverStatus === status ? 'drop-target' : ''}`}
          onDragOver={event => { event.preventDefault(); setDragOverStatus(status) }}
          onDragLeave={event => {
            if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
              setDragOverStatus('')
            }
          }}
          onDrop={event => {
            event.preventDefault()
            const taskId = Number(event.dataTransfer.getData('text/plain')) || draggedTaskId
            if (taskId !== null) void moveTask(taskId, status)
          }}>
          <div className="board-column-heading">
            <div className="board-column-label"><span className={`status-dot ${tone}`} /><h2>{label}</h2></div>
            <span className="board-count">{columnTasks.length}</span>
          </div>
          <div className="board-card-list">
            {columnTasks.map((task, index) => {
              const project = projects.find(candidate => candidate.id === task.projectId)
              const assignee = users.find(candidate => candidate.id === task.assignedUserId)
                || (currentUser.id === task.assignedUserId ? currentUser : null)
              const canMove = (project && canManageProject(project, currentUser, memberships))
                || task.assignedUserId === currentUser.id
              const initials = `${assignee?.prenom?.[0] || ''}${assignee?.nom?.[0] || ''}` || 'M'
              const dueDate = task.dateEcheance ? new Date(`${task.dateEcheance}T00:00:00`) : null
              const daysUntilDue = dueDate
                ? Math.ceil((dueDate.getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000)
                : null
              const progress = Math.min(100, Math.max(0, task.pourcentageAvancement || 0))
              return <article key={task.id} className={`board-task ${draggedTaskId === task.id ? 'dragging' : ''}`}
                draggable={canMove && updatingTaskId !== task.id}
                onDragStart={event => {
                  event.dataTransfer.effectAllowed = 'move'
                  event.dataTransfer.setData('text/plain', String(task.id))
                  setDraggedTaskId(task.id)
                }}
                onDragEnd={() => { setDraggedTaskId(null); setDragOverStatus('') }}
                style={{ animationDelay: `${index * 45}ms` }}>
                <div className="board-task-top">
                  <span className={`priority-tag ${taskPriority(task).toLowerCase()}`}>{taskPriority(task)}</span>
                  <span className={`badge ${tone}`}>{project?.nom || 'Projet'}</span>
                </div>
                <h3>{task.titre}</h3>
                {task.description && <p>{task.description}</p>}
                <div className="board-progress-label"><span>Progression</span><strong>{progress}%</strong></div>
                <div className={`progress task-progress ${progress === 100 ? 'full' : ''}`}>
                  <span style={{ width: `${progress}%` }} />
                </div>
                <div className="board-task-footer">
                  <div className={`task-due ${daysUntilDue !== null && daysUntilDue < 0 ? 'overdue' : ''} ${daysUntilDue !== null && daysUntilDue >= 0 && daysUntilDue <= 3 ? 'due-soon' : ''}`}>
                    <CalendarDays size={14} />
                    {dueDate ? dueDate.toLocaleDateString('fr-FR') : 'Sans échéance'}
                  </div>
                  {assignee ? <div className="avatar-stack" title={`${assignee.prenom || ''} ${assignee.nom || ''}`}>
                    <span className="avatar small">{initials}</span>
                  </div> : <span className="unassigned">Non assignée</span>}
                </div>
              </article>
            })}
            {!columnTasks.length && <div className="board-empty">Déposez une tâche ici</div>}
          </div>
        </section>
      })}
    </div>}
  </>
}

function CalendarPage() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/api/tasks').then(response => setTasks(response.data))
      .catch(requestError => setError(apiError(requestError, 'Impossible de charger les échéances.')))
  }, [])

  const year = month.getFullYear()
  const monthIndex = month.getMonth()
  const offset = (new Date(year, monthIndex, 1).getDay() + 6) % 7
  const dayCount = new Date(year, monthIndex + 1, 0).getDate()
  const cellCount = Math.ceil((offset + dayCount) / 7) * 7
  const cells = Array.from({ length: cellCount }, (_, index) => index - offset + 1)

  function moveMonth(amount: number) {
    setMonth(new Date(year, monthIndex + amount, 1))
  }

  return <>
    <div className="page-heading"><div><h1>Calendrier</h1><p>Consultez les échéances de vos tâches.</p></div></div>
    {error && <div className="error" role="alert">{error}</div>}
    <div className="panel calendar-panel"><div className="calendar-head">
      <button aria-label="Mois précédent" onClick={() => moveMonth(-1)}>‹</button>
      <h2>{new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(month)}</h2>
      <button aria-label="Mois suivant" onClick={() => moveMonth(1)}>›</button>
    </div>
      <div className="calendar-grid">{['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map(day => <b key={day}>{day}</b>)}
        {cells.map(day => {
          const validDay = day >= 1 && day <= dayCount
          const date = validDay ? `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}` : ''
          const dueTasks = tasks.filter(task => task.dateEcheance === date)
          const isToday = validDay && new Date().toDateString() === new Date(year, monthIndex, day).toDateString()
          return <div key={day} className={isToday ? 'today' : ''}>
            <span>{validDay ? day : ''}</span>
            {dueTasks.map(task => <small key={task.id} title={task.titre}>{task.titre}</small>)}
          </div>
        })}
      </div>
    </div>
  </>
}

function Team() {
  const [projects, setProjects] = useState<Project[]>([])
  const [users, setUsers] = useState<UserOption[]>([])
  const [usersError, setUsersError] = useState('')
  const [members, setMembers] = useState<ProjectMember[]>([])
  const location = useLocation()
  const requestedProjectId = new URLSearchParams(location.search).get('projectId') || ''
  const [projectId, setProjectId] = useState(requestedProjectId)
  const [userId, setUserId] = useState('')
  const [role, setRole] = useState('MEMBRE')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const { query } = useGlobalSearch()
  const user = storedUser()
  const selectedProject = projects.find(project => String(project.id) === projectId)
  const canManageMembers = user.role === 'ADMIN'
    || (user.id !== undefined && selectedProject?.ownerId === user.id)
    || members.some(member => member.projectId === selectedProject?.id
      && member.userId === user.id
      && member.roleProjet === 'RESPONSABLE')

  async function loadProjects() {
    setError('')
    setUsersError('')
    try {
      const [projectResponse, userResponse] = await Promise.all([
        api.get<Project[]>('/api/projects'),
      user.role === 'ADMIN'
          ? api.get<UserOption[]>('/api/users')
            .catch(requestError => {
              setUsersError(apiError(requestError, 'Impossible de charger la liste des utilisateurs.'))
              return null
            })
        : api.get<UserOption[]>('/api/users/options')
          .catch(requestError => {
            setUsersError(apiError(requestError, 'Impossible de charger la liste des utilisateurs.'))
            return null
          }),
      ])
      setProjects(projectResponse.data)
      setUsers(userResponse?.data || [])
      const firstProject = projectResponse.data[0]
      const requestedProject = projectResponse.data.find(project => String(project.id) === requestedProjectId)
      if (requestedProject) setProjectId(String(requestedProject.id))
      else if (firstProject) setProjectId(current => current || String(firstProject.id))
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de charger les projets de l’équipe.'))
    } finally {
      setLoading(false)
    }
  }

  async function loadMembers(selectedProject: string) {
    if (!selectedProject) {
      setMembers([])
      return
    }
    try {
      const response = await api.get(`/api/projects/${selectedProject}/members`)
      setMembers(response.data)
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de charger les membres du projet.'))
    }
  }

  useEffect(() => { void loadProjects() }, [])
  useEffect(() => { void loadMembers(projectId) }, [projectId])

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!projectId || !userId) return
    setSaving(true)
    setError('')
    try {
      await api.post(`/api/projects/${projectId}/members`, { userId: Number(userId), roleProjet: role })
      setUserId('')
      await loadMembers(projectId)
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible d’ajouter ce membre.'))
    } finally {
      setSaving(false)
    }
  }

  async function removeMember(member: ProjectMember) {
    const name = users.find(candidate => candidate.id === member.userId)
    const label = name ? `${name.prenom} ${name.nom}` : 'ce membre'
    if (!window.confirm(`Retirer ${label} de ce projet ?`)) return
    try {
      await api.delete(`/api/projects/${member.projectId}/members/${member.userId}`)
      await loadMembers(projectId)
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de retirer ce membre.'))
    }
  }

  async function updateMemberRole(member: ProjectMember, roleProjet: string) {
    setError('')
    try {
      const response = await api.put<ProjectMember>(
        `/api/projects/${member.projectId}/members/${member.userId}`,
        { roleProjet },
      )
      setMembers(current => current.map(candidate => candidate.id === member.id ? response.data : candidate))
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de modifier le rôle de ce membre.'))
    }
  }

  const visibleMembers = members.filter(member => {
    const profile = users.find(candidate => candidate.id === member.userId)
    return `${profile?.prenom || ''} ${profile?.nom || ''} ${profile?.email || ''} ${member.roleProjet}`
      .toLowerCase().includes(query.toLowerCase())
  })

  return <>
    <div className="page-heading"><div><h1>Équipe</h1><p>Gérez les membres associés à chaque projet.</p></div></div>
    {error && <div className="error" role="alert">{error}</div>}
    {loading ? <div className="loading">Chargement de l’équipe…</div> : <>
      <div className="team-toolbar"><label>Projet<select value={projectId} onChange={event => {
        setProjectId(event.target.value)
        setUserId('')
      }}>
        <option value="">Sélectionner un projet</option>{projects.map(project => <option key={project.id} value={project.id}>{project.nom}</option>)}
      </select></label></div>
      {projectId && <div className="stats-grid team-stats">
        {[
          { label: 'Total membres', value: members.length, Icon: Users, color: 'violet' },
          { label: 'Responsables', value: members.filter(member => member.roleProjet === 'RESPONSABLE').length, Icon: CheckCircle2, color: 'cyan' },
          { label: 'Observateurs', value: members.filter(member => member.roleProjet === 'OBSERVATEUR').length, Icon: Clock3, color: 'orange' },
        ].map(({ label, value, Icon, color }, index) => <div className="stat-card team-stat" key={label} style={{ animationDelay: `${index * 45}ms` }}>
          <div className={`stat-icon ${color}`}><Icon size={20} /></div><div><span>{label}</span><strong>{value}</strong></div>
        </div>)}
      </div>}
      {projectId && canManageMembers && <form className="panel add-member-form" onSubmit={addMember}>
        <label>Membre<select value={userId} onChange={event => setUserId(event.target.value)} required disabled={!users.length}>
          <option value="">{users.length ? 'Choisir un membre' : 'Liste des membres indisponible'}</option>
          {users.map(candidate => {
            const alreadyAdded = members.some(member => member.userId === candidate.id)
            const isCurrentUser = candidate.id === user.id
            const inactive = candidate.actif === false
            return <option key={candidate.id} value={candidate.id} disabled={alreadyAdded || isCurrentUser || inactive}>
              {candidate.prenom} {candidate.nom}{candidate.email ? ` — ${candidate.email}` : ''}
              {alreadyAdded ? ' (déjà membre)' : isCurrentUser ? ' (vous)' : inactive ? ' (inactif)' : ''}
            </option>
          })}
        </select></label>
        <label>Rôle<select value={role} onChange={event => setRole(event.target.value)}>
          <option value="MEMBRE">Membre</option><option value="RESPONSABLE">Responsable</option><option value="OBSERVATEUR">Observateur</option>
        </select></label>
        <button className="primary" disabled={saving || !userId}><Plus size={16} />{saving ? 'Ajout…' : 'Ajouter'}</button>
        {usersError && <small className="member-search-error" role="status">{usersError}</small>}
      </form>}
      {projectId && !canManageMembers && <p className="team-readonly-note">Consultation uniquement : la gestion des membres est réservée au responsable du projet ou aux responsables de projet.</p>}
      <section className="panel"><table><thead><tr><th>Membre</th><th>E-mail</th><th>Rôle du projet</th><th>Ajouté le</th>{canManageMembers && <th>Actions</th>}</tr></thead><tbody>
        {visibleMembers.map((member, index) => {
          const profile = users.find(candidate => candidate.id === member.userId)
          return <tr key={member.id} style={{ animationDelay: `${index * 45}ms` }}>
            <td><div className="member">
              <span className="avatar small">{profile ? `${profile.prenom[0]}${profile.nom[0]}` : 'M'}
                <i className={`member-status ${profile?.actif ? 'online' : ''}`} /></span>
              <strong>{profile ? `${profile.prenom} ${profile.nom}` : 'Membre du projet'}</strong></div></td>
            <td>{profile?.email || '—'}</td><td>{canManageMembers
              ? <select aria-label={`Rôle de ${profile?.prenom || 'ce membre'}`}
                value={member.roleProjet}
                onChange={event => void updateMemberRole(member, event.target.value)}>
                <option value="RESPONSABLE">Responsable</option><option value="MEMBRE">Membre</option><option value="OBSERVATEUR">Observateur</option>
              </select>
              : <span className={`badge role-badge ${member.roleProjet.toLowerCase()}`}>{member.roleProjet}</span>}</td>
            <td>{new Date(member.dateAjout).toLocaleDateString('fr-FR')}</td>
            {canManageMembers && <td><button className="icon-button remove-member" aria-label="Retirer ce membre"
              onClick={() => void removeMember(member)} style={{ animationDelay: `${index * 45}ms` }}><Trash2 size={16} /></button></td>}
          </tr>
        })}
      </tbody></table>
        {!visibleMembers.length && <div className="empty">{projectId ? 'Aucun membre correspondant.' : 'Sélectionnez un projet.'}</div>}
      </section>
    </>}
  </>
}

function Reports() {
  const [projects, setProjects] = useState<Project[]>([])
  const [error, setError] = useState('')
  const { query } = useGlobalSearch()
  useEffect(() => {
    api.get('/api/projects').then(response => setProjects(response.data))
      .catch(requestError => setError(apiError(requestError, 'Impossible de charger les rapports.')))
  }, [])
  const visibleProjects = projects.filter(project => project.nom.toLowerCase().includes(query.toLowerCase()))
  return <>
    <div className="page-heading"><div><h1>Rapports</h1><p>Analyse de la performance des projets.</p></div></div>
    {error && <div className="error" role="alert">{error}</div>}
    <section className="panel"><div className="panel-title"><h2>Complétion des projets</h2></div>
      <div className="chart"><ResponsiveContainer><BarChart data={visibleProjects}><XAxis dataKey="nom" /><YAxis /><Tooltip /><Bar dataKey="progress" fill="#329EF4" /></BarChart></ResponsiveContainer></div>
    </section>
  </>
}

function SettingsPage() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    api.get('/api/users/me').then(response => setUser(response.data))
      .catch(requestError => setError(apiError(requestError, 'Impossible de charger le profil.')))
      .finally(() => setLoading(false))
  }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!user) return
    const form = new FormData(event.currentTarget)
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await api.put(`/api/users/${user.id}`, {
        nom: String(form.get('nom')),
        prenom: String(form.get('prenom')),
        telephone: String(form.get('telephone') || ''),
      })
      setUser(response.data)
      localStorage.setItem('gestionpro_user', JSON.stringify(response.data))
      setMessage('Profil enregistré.')
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible d’enregistrer le profil.'))
    } finally {
      setSaving(false)
    }
  }

  return <>
    <div className="page-heading"><div><h1>Paramètres</h1><p>Informations du compte.</p></div></div>
    {error && <div className="error" role="alert">{error}</div>}
    {message && <div className="success" role="status">{message}</div>}
    {loading ? <div className="loading">Chargement du profil…</div> : user && <form className="panel settings-form" onSubmit={save}>
      <label>Prénom<input name="prenom" defaultValue={user.prenom} required /></label>
      <label>Nom<input name="nom" defaultValue={user.nom} required /></label>
      <label>Adresse e-mail<input value={user.email} type="email" readOnly /></label>
      <label>Téléphone<input name="telephone" defaultValue={user.telephone || ''} /></label>
      <button className="primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
    </form>}
  </>
}

function AdminUsers() {
  const [users, setUsers] = useState<User[]>([])
  const [userProjectCounts, setUserProjectCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const location = useLocation()
  const [search, setSearch] = useState(() => new URLSearchParams(location.search).get('search') || '')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [page, setPage] = useState(0)
  const [detail, setDetail] = useState<{ user: User; projects: Project[]; tasks: Task[] } | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [resetTarget, setResetTarget] = useState<User | null>(null)
  const [newPassword, setNewPassword] = useState('')

  async function loadUsers() {
    setError('')
    try {
      const [response, projectsResponse] = await Promise.all([
        api.get<User[]>('/api/users'), api.get<Project[]>('/api/projects'),
      ])
      setUsers(response.data)
      const membershipResponses = await Promise.all(projectsResponse.data.map(project =>
        api.get<ProjectMember[]>(`/api/projects/${project.id}/members`)))
      const counts: Record<string, number> = {}
      membershipResponses.flatMap(result => result.data).forEach(membership => {
        const key = String(membership.userId)
        counts[key] = (counts[key] || 0) + 1
      })
      setUserProjectCounts(counts)
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de charger les utilisateurs.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadUsers() }, [])
  useEffect(() => {
    setSearch(new URLSearchParams(location.search).get('search') || '')
    setPage(0)
  }, [location.search])

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    setSaving(true)
    setError('')
    setMessage('')
    try {
      await api.post('/api/users', {
        nom: String(form.get('nom')),
        prenom: String(form.get('prenom')),
        email: String(form.get('email')),
        password: String(form.get('password')),
        role: String(form.get('role')),
        telephone: String(form.get('telephone') || ''),
      })
      formElement.reset()
      setMessage('Le compte a été créé.')
      await loadUsers()
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de créer cet utilisateur.'))
    } finally {
      setSaving(false)
    }
  }

  async function updateUser(user: User, changes: Partial<Pick<User, 'role' | 'actif'>> & { password?: string }) {
    setError('')
    setMessage('')
    try {
      const response = await api.put<User>(`/api/users/${user.id}`, {
        nom: user.nom,
        prenom: user.prenom,
        telephone: user.telephone,
        role: changes.role ?? user.role,
        actif: changes.actif ?? user.actif,
        ...(changes.password ? { password: changes.password } : {}),
      })
      setUsers(current => current.map(candidate => candidate.id === user.id ? response.data : candidate))
      setMessage(`Le compte de ${user.prenom} ${user.nom} a été mis à jour.`)
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de modifier ce compte.'))
    }
  }

  async function openUserDetails(user: User) {
    setError('')
    setDetailLoading(true)
    try {
      const [profileResponse, projectResponse, membershipResponse, taskResponse] = await Promise.all([
        api.get<User>(`/api/users/${user.id}`),
        api.get<Project[]>('/api/projects'),
        api.get<ProjectMember[]>(`/api/members/${user.id}/projects`),
        api.get<Task[]>(`/api/tasks/assigned/${user.id}`),
      ])
      const projectIds = new Set(membershipResponse.data.map(member => member.projectId))
      setDetail({
        user: profileResponse.data,
        projects: projectResponse.data.filter(project => project.ownerId === user.id || projectIds.has(project.id)),
        tasks: taskResponse.data,
      })
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de charger le profil détaillé.'))
    } finally {
      setDetailLoading(false)
    }
  }

  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!resetTarget) return
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await api.put<User>(`/api/users/${resetTarget.id}`, {
        nom: resetTarget.nom,
        prenom: resetTarget.prenom,
        telephone: resetTarget.telephone,
        role: resetTarget.role,
        actif: resetTarget.actif,
        password: newPassword,
      })
      setUsers(current => current.map(user => user.id === resetTarget.id ? response.data : user))
      setMessage(`Le mot de passe de ${resetTarget.prenom} ${resetTarget.nom} a été réinitialisé.`)
      setResetTarget(null)
      setNewPassword('')
    } catch (requestError) {
      setError(apiError(requestError, 'Impossible de réinitialiser ce mot de passe.'))
    } finally {
      setSaving(false)
    }
  }

  const filteredUsers = users.filter(user => {
    const matchesText = `${user.id} ${user.prenom} ${user.nom} ${user.email}`.toLowerCase().includes(search.trim().toLowerCase())
    return matchesText && (roleFilter === 'ALL' || user.role === roleFilter)
      && (statusFilter === 'ALL' || (statusFilter === 'ACTIVE' ? user.actif : !user.actif))
  })
  const pageSize = 10
  const pageCount = Math.max(1, Math.ceil(filteredUsers.length / pageSize))
  const safePage = Math.min(page, pageCount - 1)
  const visibleUsers = filteredUsers.slice(safePage * pageSize, (safePage + 1) * pageSize)

  return <>
    <div className="page-heading"><div><h1>Gestion des utilisateurs</h1><p>Comptes, rôles et accès à la plateforme.</p></div></div>
    {error && <div className="error" role="alert">{error}</div>}
    {message && <div className="success" role="status">{message}</div>}
    <form className="panel admin-user-form" onSubmit={createUser}>
      <div className="panel-title"><div><h2>Créer un compte</h2><small>Les inscriptions publiques restent limitées au rôle membre.</small></div></div>
      <div className="admin-user-fields">
        <label>Prénom<input name="prenom" autoComplete="given-name" required /></label>
        <label>Nom<input name="nom" autoComplete="family-name" required /></label>
        <label>E-mail<input name="email" type="email" autoComplete="email" required /></label>
        <label>Mot de passe temporaire<input name="password" type="password" minLength={8} required /></label>
        <label>Rôle<select name="role" defaultValue="MEMBRE">
          <option value="MEMBRE">Membre</option><option value="CHEF_PROJET">Chef de projet</option><option value="ADMIN">Administrateur</option>
        </select></label>
        <label>Téléphone<input name="telephone" autoComplete="tel" /></label>
      </div>
      <button className="primary" disabled={saving}>{saving ? 'Création…' : 'Créer le compte'}</button>
    </form>
    <section className="panel admin-user-table">
      <div className="panel-title"><div><h2>Comptes enregistrés</h2><small>{filteredUsers.length} utilisateur(s)</small></div></div>
      <div className="admin-user-filters">
        <label className="search"><Search size={16} /><input placeholder="Nom, e-mail ou ID…" value={search}
          onChange={event => { setSearch(event.target.value); setPage(0) }} /></label>
        <label>Rôle<select value={roleFilter} onChange={event => { setRoleFilter(event.target.value); setPage(0) }}>
          <option value="ALL">Tous les rôles</option><option value="ADMIN">Admin</option>
          <option value="CHEF_PROJET">Chef de projet</option><option value="MEMBRE">Membre</option>
        </select></label>
        <label>Statut<select value={statusFilter} onChange={event => { setStatusFilter(event.target.value); setPage(0) }}>
          <option value="ALL">Tous les statuts</option><option value="ACTIVE">Actif</option><option value="INACTIVE">Inactif</option>
        </select></label>
      </div>
      {loading ? <div className="loading">Chargement des utilisateurs…</div> : <>
        <div className="admin-user-scroll"><table>
          <thead><tr><th>ID</th><th>Utilisateur</th><th>E-mail</th><th>Téléphone</th><th>Rôle</th><th>État</th><th>Créé le</th><th>Projets</th><th>Actions</th></tr></thead>
          <tbody>{visibleUsers.map(user => <tr key={user.id}>
            <td>{user.id}</td>
            <td><button className="admin-user-name" type="button" onClick={() => void openUserDetails(user)}>
              <span className="avatar small">{user.prenom[0]}{user.nom[0]}</span><strong>{user.prenom} {user.nom}</strong>
            </button></td>
            <td>{user.email}</td><td>{user.telephone || '—'}</td>
            <td><select aria-label={`Rôle de ${user.prenom} ${user.nom}`} value={user.role}
              onChange={event => void updateUser(user, { role: event.target.value })}>
              <option value="MEMBRE">Membre</option><option value="CHEF_PROJET">Chef de projet</option><option value="ADMIN">Administrateur</option>
            </select></td>
            <td><span className={`member-state ${user.actif ? 'active' : ''}`}>{user.actif ? 'Actif' : 'Inactif'}</span></td>
            <td>{user.dateCreation ? new Date(user.dateCreation).toLocaleDateString('fr-FR') : '—'}</td>
            <td>{userProjectCounts[String(user.id)] || 0}</td>
            <td><div className="admin-user-actions">
              <button className="secondary-button" type="button" onClick={() => setResetTarget(user)}>Mot de passe</button>
              <button className={user.actif ? 'secondary-button' : 'primary'} type="button"
                onClick={() => void updateUser(user, { actif: !user.actif })}>
                {user.actif ? 'Désactiver' : 'Réactiver'}
              </button>
            </div></td>
          </tr>)}</tbody>
        </table></div>
        {!visibleUsers.length && <div className="empty">Aucun utilisateur ne correspond aux filtres.</div>}
        <div className="admin-pagination"><span>Page {safePage + 1} sur {pageCount}</span>
          <div><button className="secondary-button" type="button" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>Précédent</button>
            <button className="secondary-button" type="button" disabled={safePage + 1 >= pageCount} onClick={() => setPage(safePage + 1)}>Suivant</button></div>
        </div>
      </>}
    </section>
    {resetTarget && <div className="modal-backdrop" role="presentation" onMouseDown={event => {
      if (event.target === event.currentTarget) { setResetTarget(null); setNewPassword('') }
    }}><form className="modal admin-modal" onSubmit={resetPassword}>
      <div className="modal-title"><div><h2>Réinitialiser le mot de passe</h2><small>{resetTarget.prenom} {resetTarget.nom}</small></div>
        <button type="button" aria-label="Fermer" onClick={() => { setResetTarget(null); setNewPassword('') }}>×</button></div>
      <label>Nouveau mot de passe<input type="password" minLength={8} required autoComplete="new-password"
        value={newPassword} onChange={event => setNewPassword(event.target.value)} /></label>
      <div className="modal-actions"><button type="button" onClick={() => { setResetTarget(null); setNewPassword('') }}>Annuler</button>
        <button className="primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Réinitialiser'}</button></div>
    </form></div>}
    {detailLoading && <div className="modal-backdrop"><div className="modal"><div className="loading">Chargement du profil…</div></div></div>}
    {detail && <div className="modal-backdrop" role="presentation" onMouseDown={event => {
      if (event.target === event.currentTarget) setDetail(null)
    }}><div className="modal admin-modal">
      <div className="modal-title"><div><h2>{detail.user.prenom} {detail.user.nom}</h2><small>{detail.user.email}</small></div>
        <button type="button" aria-label="Fermer" onClick={() => setDetail(null)}>×</button></div>
      <div className="admin-profile-meta"><span>{detail.user.role}</span><span>{detail.user.actif ? 'Actif' : 'Inactif'}</span>
        <span>{detail.user.telephone || 'Téléphone non renseigné'}</span></div>
      <h3>Projets associés ({detail.projects.length})</h3>
      <div className="admin-profile-list">{detail.projects.map(project => <Link key={project.id} to={`/projects/${project.id}`} onClick={() => setDetail(null)}>
        <strong>{project.nom}</strong><small>{project.statut.replace(/_/g, ' ')} · {project.progress || 0}%</small>
      </Link>)}{!detail.projects.length && <small>Aucun projet associé.</small>}</div>
      <h3>Tâches assignées ({detail.tasks.length})</h3>
      <div className="admin-profile-list">{detail.tasks.slice(0, 8).map(task => <div key={task.id}>
        <strong>{task.titre}</strong><small>{taskStatus(task).replace(/_/g, ' ')}</small>
      </div>)}{!detail.tasks.length && <small>Aucune tâche assignée.</small>}</div>
    </div></div>}
  </>
}

function AdminOnly({ children }: { children: React.ReactNode }) {
  return storedUser().role === 'ADMIN' ? <>{children}</> : <Navigate to="/" replace />
}

export default function App() {
  return <Routes>
    <Route path="/login" element={<Login />} />
    <Route path="/" element={<Protected><Dashboard /></Protected>} />
    <Route path="/projects/:id" element={<Protected><ProjectDetails /></Protected>} />
    <Route path="/projects" element={<Protected><Projects /></Protected>} />
    <Route path="/tasks" element={<Protected><Tasks /></Protected>} />
    <Route path="/board" element={<Protected><Board /></Protected>} />
    <Route path="/calendar" element={<Protected><CalendarPage /></Protected>} />
    <Route path="/team" element={<Protected><Team /></Protected>} />
    <Route path="/reports" element={<Protected><Reports /></Protected>} />
    <Route path="/settings" element={<Protected><SettingsPage /></Protected>} />
    <Route path="/search" element={<Protected><SearchResults /></Protected>} />
    <Route path="/notifications" element={<Protected><NotificationsPage /></Protected>} />
    <Route path="/admin/users" element={<Protected><AdminOnly><AdminUsers /></AdminOnly></Protected>} />
    <Route path="*" element={<Navigate to="/" />} />
  </Routes>
}
