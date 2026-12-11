import React, { createContext, FormEvent, useContext, useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3, Bell, Briefcase, CalendarDays, CheckCircle2, Clock3,
  FolderKanban, LayoutDashboard, ListTodo, LogOut, Plus, Search, Settings as SettingsIcon,
  Trash2, Users, X,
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
}
type User = { id: number; nom: string; prenom: string; email: string; telephone: string; role: string; actif: boolean }
type UserOption = Pick<User, 'id' | 'nom' | 'prenom'> & Partial<Pick<User, 'email' | 'actif'>>
type ProjectMember = { id: number; projectId: number; userId: number; roleProjet: string; dateAjout: string }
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
  const data = error.response?.data as { detail?: string; message?: string } | undefined
  return data?.detail || data?.message || fallback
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

function Shell({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const user = storedUser()
  const currentPath = location.pathname.startsWith('/projects') ? '/projects' : location.pathname

  return (
    <SearchContext.Provider value={{ query, setQuery }}>
      <div className="app-shell">
        <aside className="sidebar">
          <div className="brand"><span className="brand-mark">G</span><strong>GestionPro</strong></div>
          <nav>{nav.map(([label, path, key], index) => {
            const Icon = icons[index]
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
            <div><strong key={currentPath}>{nav.find(item => item[1] === currentPath)?.[0] || 'GestionPro'}</strong></div>
            <div className="top-actions">
              <label className="search" aria-label="Rechercher dans la page">
                <Search size={17} />
                <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Rechercher" />
              </label>
              <button className="icon-button" aria-label="Notifications"><Bell size={19} /></button>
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
  const overdue = tasks.filter(task => task.dateEcheance
    && new Date(`${task.dateEcheance}T00:00:00`) < new Date(new Date().setHours(0, 0, 0, 0))
    && taskStatus(task) !== 'DONE').length
  const currentMonth = new Date()
  const taskHistory = Array.from({ length: 6 }, (_, index) => {
    const month = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 5 + index, 1)
    const tasksInMonth = tasks.filter(task => {
      const sourceDate = task.dateDebut || task.dateEcheance
      if (!sourceDate) return false
      const taskDate = new Date(`${sourceDate}T00:00:00`)
      return taskDate.getFullYear() === month.getFullYear() && taskDate.getMonth() === month.getMonth()
    }).length
    return {
      name: new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(month).replace('.', ''),
      tasks: tasksInMonth,
    }
  })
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
        { label: 'Projets totaux', value: projects.length, Icon: Briefcase, color: 'violet', note: 'Dans votre espace' },
        { label: 'Projets terminés', value: projects.filter(project => project.statut === 'TERMINE').length, Icon: CheckCircle2, color: 'green', note: 'Livrés avec succès' },
        { label: 'Projets en cours', value: projects.filter(project => project.statut === 'EN_COURS').length, Icon: FolderKanban, color: 'cyan', note: 'Actuellement actifs' },
        { label: 'Projets à démarrer', value: projects.filter(project => project.statut === 'PLANIFIE').length, Icon: Clock3, color: 'orange', note: 'Planifiés' },
      ].map(({ label, value, Icon, color, note }, index) => <div className={`stat-card dashboard-stat ${index === 0 ? 'featured' : ''}`} key={label}
        style={{ animationDelay: `${index * 45}ms` }}>
        <div className={`stat-icon ${color}`}><Icon size={21} /></div>
        <div className="dashboard-stat-copy"><span>{label}</span><strong>{value}</strong><small>{note}</small></div>
      </div>)}
    </div>
    <div className="dashboard-grid">
      <section className="panel dashboard-panel history-panel">
        <div className="panel-title"><div><h2>Historique de l’activité</h2><small>Tâches planifiées sur les six derniers mois</small></div></div>
        <div className="chart"><ResponsiveContainer><BarChart data={taskHistory}>
          <XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip />
          <Bar dataKey="tasks" name="Tâches" fill="#329EF4" radius={[6, 6, 0, 0]} />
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
          <div><span>En retard</span><strong className={overdue ? 'warning-text' : ''}>{overdue}</strong></div>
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
      const response = await api.get('/api/projects')
      setProjects(response.data)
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
      ownerId: editing?.ownerId ?? user.id,
    }
    if (!payload.ownerId) {
      setError('Votre session ne contient pas d’identifiant utilisateur. Reconnectez-vous.')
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
    if (!window.confirm(`Supprimer le projet « ${project.nom} » ?`)) return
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

  return <>
    <div className="page-heading"><div><h1>Projets</h1><p>Gérez l’ensemble de vos initiatives.</p></div>
      <button className="primary" onClick={() => { setEditing(null); setShowForm(true) }}><Plus size={17} />Nouveau projet</button>
    </div>
    {error && <div className="error" role="alert">{error}</div>}
    {loading ? <div className="loading">Chargement des projets…</div> : <>
      <div className="cards-grid">{visibleProjects.map(project => <article className="project-card" key={project.id}>
        <div className="card-row"><span className={`badge ${project.statut.toLowerCase()}`}>{project.statut.replace(/_/g, ' ')}</span>
          <div className="card-actions">
            <button type="button" className="text-button" onClick={() => openEdit(project)}>Modifier</button>
            <button type="button" className="icon-button" aria-label={`Supprimer ${project.nom}`} onClick={() => void remove(project)}><Trash2 size={16} /></button>
          </div>
        </div>
        <h3>{project.nom}</h3><p>{project.description || 'Aucune description'}</p>
        <div className="dates"><Clock3 size={15} />{project.dateDebut} — {project.dateFin}</div>
        <div className="progress-row"><span>Progression</span><strong>{project.progress || 0}%</strong></div>
        <div className="progress"><span style={{ width: `${project.progress || 0}%` }} /></div>
      </article>)}</div>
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
      <div className="modal-actions"><button type="button" onClick={() => setShowForm(false)}>Annuler</button>
        <button className="primary" disabled={saving}>{saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Créer le projet'}</button></div>
    </form></div>}
  </>
}

function Tasks() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [editing, setEditing] = useState<Task | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('')
  const { query } = useGlobalSearch()
  const user = storedUser()

  async function load() {
    setError('')
    try {
      const [taskResponse, projectResponse] = await Promise.all([api.get('/api/tasks'), api.get('/api/projects')])
      setTasks(taskResponse.data)
      setProjects(projectResponse.data)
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
      assignedUserId: editing?.assignedUserId ?? user.id ?? null,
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

  const visibleTasks = tasks.filter(task => {
    const searchMatches = `${task.titre} ${task.description || ''}`.toLowerCase().includes(query.toLowerCase())
    return searchMatches
      && (!statusFilter || taskStatus(task) === statusFilter)
      && (!priorityFilter || taskPriority(task) === priorityFilter)
  })

  return <>
    <div className="page-heading"><div><h1>Tâches</h1><p>Suivez l’avancement de l’équipe.</p></div>
      <button className="primary" onClick={() => { setEditing(null); setShowForm(true) }}><Plus size={17} />Nouvelle tâche</button>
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
          {list.map(task => <article className="task-card" key={task.id}>
            <div className="card-row"><div className={`priority ${taskPriority(task).toLowerCase()}`}>{taskPriority(task)}</div>
              <div className="card-actions"><button type="button" className="text-button" onClick={() => { setEditing(task); setShowForm(true) }}>Modifier</button>
                <button type="button" className="icon-button" aria-label={`Supprimer ${task.titre}`} onClick={() => void remove(task)}><Trash2 size={15} /></button></div>
            </div>
            <h4>{task.titre}</h4><p>{task.description}</p>
            <div className="task-meta"><span><CalendarDays size={14} />{task.dateEcheance || 'Sans échéance'}</span></div>
            <div className="task-meta">{projects.find(project => project.id === task.projectId)?.nom || `Projet #${task.projectId}`}</div>
          </article>)}
          {!list.length && <div className="kanban-empty">Aucune tâche</div>}
        </section>
      })}
    </div>}
    {showForm && <div className="modal-backdrop"><form className="modal" onSubmit={save}>
      <div className="modal-title"><h2>{editing ? 'Modifier la tâche' : 'Nouvelle tâche'}</h2>
        <button type="button" aria-label="Fermer" onClick={() => setShowForm(false)}><X /></button></div>
      <label>Titre</label><input name="titre" defaultValue={editing?.titre} required />
      <label>Description</label><textarea name="description" defaultValue={editing?.description || ''} />
      <div className="form-grid"><div><label>Projet</label><select name="projectId" defaultValue={editing?.projectId || ''} required>
        <option value="">Sélectionner</option>{projects.map(project => <option key={project.id} value={project.id}>{project.nom}</option>)}
      </select></div><div><label>Priorité</label><select name="priority" defaultValue={editing ? taskPriority(editing) : 'MEDIUM'}>
        <option value="LOW">Basse</option><option value="MEDIUM">Moyenne</option><option value="HIGH">Haute</option><option value="URGENT">Urgente</option>
      </select></div></div>
      <div className="form-grid"><div><label>Date de début</label><input type="date" name="dateDebut" defaultValue={editing?.dateDebut || ''} /></div>
        <div><label>Échéance</label><input type="date" name="dateEcheance" defaultValue={editing?.dateEcheance || ''} /></div></div>
      <label>Statut</label><select name="status" defaultValue={editing ? taskStatus(editing) : 'TODO'}>
        {taskColumns.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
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
  const [projectFilter, setProjectFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [draggedTaskId, setDraggedTaskId] = useState<number | null>(null)
  const [dragOverStatus, setDragOverStatus] = useState('')
  const [updatingTaskId, setUpdatingTaskId] = useState<number | null>(null)
  const { query } = useGlobalSearch()
  const currentUser = storedUser()
  const canBrowseUsers = currentUser.role === 'ADMIN' || currentUser.role === 'CHEF_PROJET'

  async function load() {
    setError('')
    try {
      const [taskResponse, projectResponse, userResponse] = await Promise.all([
        api.get<Task[]>('/api/tasks'),
        api.get<Project[]>('/api/projects'),
        api.get<UserOption[]>('/api/users/options'),
      ])
      setTasks(taskResponse.data)
      setProjects(projectResponse.data)
      setUsers(userResponse.data)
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
              const canMove = canBrowseUsers || task.assignedUserId === currentUser.id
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
  const [projectId, setProjectId] = useState('')
  const [userId, setUserId] = useState('')
  const [role, setRole] = useState('MEMBRE')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const { query } = useGlobalSearch()
  const user = storedUser()
  const canBrowseUsers = user.role === 'ADMIN' || user.role === 'CHEF_PROJET'
  const selectedProject = projects.find(project => String(project.id) === projectId)
  const canManageMembers = canBrowseUsers
    || (user.id !== undefined && selectedProject?.ownerId === user.id)

  async function loadProjects() {
    setError('')
    setUsersError('')
    try {
      const [projectResponse, userResponse] = await Promise.all([
        api.get<Project[]>('/api/projects'),
        canBrowseUsers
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
      if (firstProject) setProjectId(current => current || String(firstProject.id))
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
            <td>{profile?.email || '—'}</td><td><span className={`badge role-badge ${member.roleProjet.toLowerCase()}`}>{member.roleProjet}</span></td>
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

export default function App() {
  return <Routes>
    <Route path="/login" element={<Login />} />
    <Route path="/" element={<Protected><Dashboard /></Protected>} />
    <Route path="/projects" element={<Protected><Projects /></Protected>} />
    <Route path="/tasks" element={<Protected><Tasks /></Protected>} />
    <Route path="/board" element={<Protected><Board /></Protected>} />
    <Route path="/calendar" element={<Protected><CalendarPage /></Protected>} />
    <Route path="/team" element={<Protected><Team /></Protected>} />
    <Route path="/reports" element={<Protected><Reports /></Protected>} />
    <Route path="/settings" element={<Protected><SettingsPage /></Protected>} />
    <Route path="*" element={<Navigate to="/" />} />
  </Routes>
}
