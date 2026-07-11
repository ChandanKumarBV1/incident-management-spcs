import React, { useState, useEffect, createContext, useContext } from 'react'
import axios from 'axios'

const API = '/api'
const AuthContext = createContext(null)

function useAuth() { return useContext(AuthContext) }

function apiClient(token) {
  const instance = axios.create({ baseURL: API })
  if (token) {
    instance.defaults.headers.common['X-Token'] = token
    instance.defaults.headers.common['X-Username'] = ''
    instance.defaults.headers.common['X-User-Role'] = ''
  }
  return instance
}

// ==================== APP ====================
export default function App() {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(localStorage.getItem('token'))

  useEffect(() => {
    const stored = localStorage.getItem('user')
    if (stored) setUser(JSON.parse(stored))
  }, [])

  const login = async (username, password) => {
    const res = await axios.post(`${API}/auth/login`, { username, password })
    setToken(res.data.access_token)
    setUser(res.data.user)
    localStorage.setItem('token', res.data.access_token)
    localStorage.setItem('user', JSON.stringify(res.data.user))
  }

  const logout = () => {
    axios.post(`${API}/auth/logout`, {}, { headers: { 'X-Token': token } })
    setToken(null)
    setUser(null)
    localStorage.clear()
  }

  if (!user) return <LoginPage onLogin={login} />

  return (
    <AuthContext.Provider value={{ user, token, logout }}>
      <AppLayout />
    </AuthContext.Provider>
  )
}

// ==================== LOGIN ====================
function LoginPage({ onLogin }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      await onLogin(username, password)
    } catch (err) {
      setError(err.response?.data?.detail || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-container">
      <div className="login-card">
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <div style={{ width: '48px', height: '48px', background: '#F66C89', borderRadius: '12px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px' }}>
            <span style={{ fontSize: '24px', color: '#fff' }}>⚡</span>
          </div>
        </div>
        <h1 className="login-title">Incident Management</h1>
        <p className="login-subtitle">Sign in to your account</p>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Username</label>
            <input className="form-input" value={username} onChange={e => setUsername(e.target.value)} placeholder="Enter username" />
          </div>
          <div className="form-group">
            <label className="form-label">Password</label>
            <input className="form-input" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter password" />
          </div>
          <button className="btn btn-primary" style={{ width: '100%', marginTop: '8px' }} disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
        <p style={{ fontSize: '12px', color: '#888', textAlign: 'center', marginTop: '20px' }}>
          Viewer: INCIDENT_VIEWER_USER | Admin: INCIDENT_ADMIN_USER
        </p>
      </div>
    </div>
  )
}

// ==================== APP LAYOUT ====================
function AppLayout() {
  const { user, logout } = useAuth()
  const [activePage, setActivePage] = useState('dashboard')

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: '📊', section: 'MAIN' },
    { id: 'incidents', label: 'All Incidents', icon: '📋', section: 'INCIDENTS' },
    { id: 'create', label: 'Log Incident', icon: '➕', section: 'INCIDENTS' },
  ]

  if (user.role === 'ADMIN') {
    navItems.push(
      { id: 'close', label: 'Close Incidents', icon: '✅', section: 'INCIDENTS' },
      { id: 'costs', label: 'Cost Dashboard', icon: '💰', section: 'ADMIN' },
      { id: 'users', label: 'User Management', icon: '👥', section: 'ADMIN' },
      { id: 'audit', label: 'Audit Log', icon: '📜', section: 'ADMIN' },
    )
  }

  const sections = [...new Set(navItems.map(i => i.section))]

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="sidebar-logo">
            <div className="sidebar-logo-icon">⚡</div>
            IMS Enterprise
          </div>
        </div>
        <nav className="sidebar-nav">
          {sections.map(section => (
            <div key={section}>
              <div className="nav-section-title">{section}</div>
              {navItems.filter(i => i.section === section).map(item => (
                <div key={item.id} className={`nav-item ${activePage === item.id ? 'active' : ''}`} onClick={() => setActivePage(item.id)}>
                  <span className="nav-item-icon">{item.icon}</span>
                  {item.label}
                </div>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-user">
          <div className="user-avatar">{user.display_name?.[0] || 'U'}</div>
          <div className="user-info">
            <div className="user-name">{user.display_name}</div>
            <div className="user-role">{user.role}</div>
          </div>
          <button onClick={logout} style={{ background: 'none', border: 'none', color: '#F66C89', cursor: 'pointer', fontSize: '18px' }} title="Logout">⏻</button>
        </div>
      </aside>

      <main className="main-content">
        {activePage === 'dashboard' && <DashboardPage />}
        {activePage === 'incidents' && <IncidentsPage />}
        {activePage === 'create' && <CreateIncidentPage />}
        {activePage === 'close' && <CloseIncidentPage />}
        {activePage === 'costs' && <CostDashboardPage />}
        {activePage === 'users' && <UsersPage />}
        {activePage === 'audit' && <AuditPage />}
      </main>
    </div>
  )
}

// ==================== DASHBOARD PAGE ====================
function DashboardPage() {
  const { token, user } = useAuth()
  const [kpis, setKpis] = useState(null)
  const [trend, setTrend] = useState([])
  const [severity, setSeverity] = useState([])
  const [activity, setActivity] = useState([])

  useEffect(() => {
    const headers = { 'X-Token': token, 'X-Username': user.username, 'X-User-Role': user.role }
    axios.get(`${API}/dashboard/kpis`, { headers }).then(r => setKpis(r.data))
    axios.get(`${API}/dashboard/trend`, { headers }).then(r => setTrend(r.data.data || []))
    axios.get(`${API}/dashboard/severity-distribution`, { headers }).then(r => setSeverity(r.data.data || []))
    axios.get(`${API}/dashboard/recent-activity`, { headers }).then(r => setActivity(r.data.data || []))
  }, [])

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">Overview of incident management metrics</p>
        </div>
      </div>

      {kpis && (
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-icon total">📊</div>
            <div><div className="kpi-value">{kpis.total_incidents}</div><div className="kpi-label">Total Incidents</div></div>
          </div>
          <div className="kpi-card">
            <div className="kpi-icon open">⚠️</div>
            <div><div className="kpi-value">{kpis.open_incidents}</div><div className="kpi-label">Open</div></div>
          </div>
          <div className="kpi-card">
            <div className="kpi-icon closed">✅</div>
            <div><div className="kpi-value">{kpis.closed_incidents}</div><div className="kpi-label">Closed</div></div>
          </div>
          <div className="kpi-card">
            <div className="kpi-icon time">⏱️</div>
            <div><div className="kpi-value">{kpis.avg_resolution_hours}h</div><div className="kpi-label">Avg Resolution</div></div>
          </div>
          <div className="kpi-card">
            <div className="kpi-icon critical">🔥</div>
            <div><div className="kpi-value">{kpis.in_progress}</div><div className="kpi-label">In Progress</div></div>
          </div>
          <div className="kpi-card">
            <div className="kpi-icon breach">🚨</div>
            <div><div className="kpi-value">{kpis.sla_breaches}</div><div className="kpi-label">SLA Breaches</div></div>
          </div>
        </div>
      )}

      <div className="charts-grid">
        <div className="card">
          <div className="card-header"><h3 className="card-title">Severity Distribution</h3></div>
          {severity.map(s => (
            <div key={s.SEVERITY} style={{ display: 'flex', alignItems: 'center', marginBottom: '12px' }}>
              <span className={`badge badge-${s.SEVERITY?.toLowerCase()}`} style={{ minWidth: '80px', justifyContent: 'center' }}>{s.SEVERITY}</span>
              <div style={{ flex: 1, marginLeft: '12px' }}>
                <div className="cost-bar">
                  <div className="cost-bar-fill" style={{ width: `${Math.min((s.COUNT / (kpis?.total_incidents || 1)) * 100, 100)}%`, background: s.SEVERITY === 'CRITICAL' ? '#ef4444' : s.SEVERITY === 'HIGH' ? '#f59e0b' : s.SEVERITY === 'MEDIUM' ? '#3b82f6' : '#10b981' }} />
                </div>
              </div>
              <span style={{ marginLeft: '12px', fontWeight: '600', fontSize: '14px' }}>{s.COUNT}</span>
            </div>
          ))}
        </div>

        <div className="card">
          <div className="card-header"><h3 className="card-title">Recent Activity</h3></div>
          <div style={{ maxHeight: '300px', overflow: 'auto' }}>
            {activity.map((a, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '13px', fontWeight: '500' }}>{a.ACTION}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-light)' }}>{a.PERFORMED_BY} • {a.ENTITY_ID}</div>
                </div>
                <span className={`badge badge-${a.USER_ROLE?.toLowerCase()}`}>{a.USER_ROLE}</span>
              </div>
            ))}
            {activity.length === 0 && <p style={{ color: 'var(--text-light)', fontSize: '14px' }}>No recent activity</p>}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header"><h3 className="card-title">Daily Trend (Last 30 Days)</h3></div>
        <table className="data-table">
          <thead><tr><th>Date</th><th>Created</th><th>Resolved</th></tr></thead>
          <tbody>
            {trend.slice(0, 10).map(t => (
              <tr key={t.DATE}><td>{t.DATE}</td><td>{t.CREATED}</td><td>{t.RESOLVED}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ==================== INCIDENTS PAGE ====================
function IncidentsPage() {
  const { token, user } = useAuth()
  const [incidents, setIncidents] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState({ status: '', severity: '', priority: '' })

  const fetchIncidents = () => {
    const headers = { 'X-Token': token, 'X-Username': user.username, 'X-User-Role': user.role }
    const params = { page, limit: 15, ...Object.fromEntries(Object.entries(filters).filter(([_, v]) => v)) }
    axios.get(`${API}/incidents`, { headers, params }).then(r => {
      setIncidents(r.data.incidents || [])
      setTotal(r.data.total || 0)
    })
  }

  useEffect(() => { fetchIncidents() }, [page, filters])

  return (
    <div>
      <div className="page-header">
        <div><h1 className="page-title">All Incidents</h1><p className="page-subtitle">{total} total incidents</p></div>
      </div>

      <div className="card" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <select className="form-select" style={{ width: 'auto' }} value={filters.status} onChange={e => setFilters({ ...filters, status: e.target.value })}>
            <option value="">All Status</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="CLOSED">Closed</option>
            <option value="RESOLVED">Resolved</option>
          </select>
          <select className="form-select" style={{ width: 'auto' }} value={filters.severity} onChange={e => setFilters({ ...filters, severity: e.target.value })}>
            <option value="">All Severity</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
          <select className="form-select" style={{ width: 'auto' }} value={filters.priority} onChange={e => setFilters({ ...filters, priority: e.target.value })}>
            <option value="">All Priority</option>
            <option value="P1">P1</option>
            <option value="P2">P2</option>
            <option value="P3">P3</option>
            <option value="P4">P4</option>
          </select>
        </div>
      </div>

      <div className="card">
        <table className="data-table">
          <thead>
            <tr><th>Incident #</th><th>Title</th><th>Severity</th><th>Priority</th><th>Status</th><th>Created By</th><th>Created At</th></tr>
          </thead>
          <tbody>
            {incidents.map(inc => (
              <tr key={inc.INCIDENT_NUMBER}>
                <td><strong>{inc.INCIDENT_NUMBER}</strong></td>
                <td>{inc.TITLE}</td>
                <td><span className={`badge badge-${inc.SEVERITY?.toLowerCase()}`}>{inc.SEVERITY}</span></td>
                <td>{inc.PRIORITY}</td>
                <td><span className={`badge badge-${inc.STATUS?.toLowerCase().replace(' ', '-')}`}>{inc.STATUS}</span></td>
                <td>{inc.CREATED_BY}</td>
                <td>{new Date(inc.CREATED_AT).toLocaleDateString()}</td>
              </tr>
            ))}
            {incidents.length === 0 && <tr><td colSpan="7" style={{ textAlign: 'center', color: 'var(--text-light)' }}>No incidents found</td></tr>}
          </tbody>
        </table>
        <div className="pagination">
          <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}>← Prev</button>
          <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Page {page} of {Math.ceil(total / 15) || 1}</span>
          <button disabled={page >= Math.ceil(total / 15)} onClick={() => setPage(p => p + 1)}>Next →</button>
        </div>
      </div>
    </div>
  )
}

// ==================== CREATE INCIDENT PAGE ====================
function CreateIncidentPage() {
  const { token, user } = useAuth()
  const [form, setForm] = useState({ title: '', description: '', severity: 'MEDIUM', priority: 'P3', category: '', assigned_to: '' })
  const [alert, setAlert] = useState(null)
  const [created, setCreated] = useState(null)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.title.trim()) { setAlert({ type: 'error', msg: 'Title is required' }); return }
    try {
      const headers = { 'X-Token': token, 'X-Username': user.username, 'X-User-Role': user.role }
      const res = await axios.post(`${API}/incidents`, form, { headers })
      setCreated(res.data.incident)
      setForm({ title: '', description: '', severity: 'MEDIUM', priority: 'P3', category: '', assigned_to: '' })
      setAlert({ type: 'success', msg: 'Incident created successfully!' })
    } catch (err) {
      setAlert({ type: 'error', msg: err.response?.data?.detail || 'Failed to create incident' })
    }
  }

  return (
    <div>
      <div className="page-header"><div><h1 className="page-title">Log New Incident</h1><p className="page-subtitle">Report a new issue or incident</p></div></div>
      {alert && <div className={`alert alert-${alert.type}`}>{alert.msg}</div>}

      <div className="card">
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Title *</label>
            <input className="form-input" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Brief summary of the incident" />
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea className="form-textarea" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Detailed description..." />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="form-group">
              <label className="form-label">Severity</label>
              <select className="form-select" value={form.severity} onChange={e => setForm({ ...form, severity: e.target.value })}>
                <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option><option value="CRITICAL">Critical</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Priority</label>
              <select className="form-select" value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}>
                <option value="P4">P4 - Low</option><option value="P3">P3 - Medium</option><option value="P2">P2 - High</option><option value="P1">P1 - Critical</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Category</label>
              <select className="form-select" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                <option value="">Select category</option><option value="NETWORK">Network</option><option value="APPLICATION">Application</option>
                <option value="DATABASE">Database</option><option value="SECURITY">Security</option><option value="HARDWARE">Hardware</option><option value="OTHER">Other</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Assign To</label>
              <input className="form-input" value={form.assigned_to} onChange={e => setForm({ ...form, assigned_to: e.target.value })} placeholder="Username" />
            </div>
          </div>
          <button className="btn btn-accent" type="submit">Submit Incident</button>
        </form>
      </div>

      {created && (
        <div className="card" style={{ borderLeft: '4px solid var(--success)' }}>
          <h3 style={{ marginBottom: '12px', color: 'var(--success)' }}>Incident Created Successfully</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '14px' }}>
            <div><strong>Number:</strong> {created.INCIDENT_NUMBER}</div>
            <div><strong>Status:</strong> <span className="badge badge-open">OPEN</span></div>
            <div><strong>Created By:</strong> {created.CREATED_BY}</div>
            <div><strong>Created At:</strong> {new Date(created.CREATED_AT).toLocaleString()}</div>
          </div>
        </div>
      )}
    </div>
  )
}

// ==================== CLOSE INCIDENT PAGE (ADMIN ONLY) ====================
function CloseIncidentPage() {
  const { token, user } = useAuth()
  const [incidents, setIncidents] = useState([])
  const [selected, setSelected] = useState(null)
  const [closeForm, setCloseForm] = useState({ remarks: '', resolution_notes: '', status: 'CLOSED' })
  const [alert, setAlert] = useState(null)

  const fetchOpen = () => {
    const headers = { 'X-Token': token, 'X-Username': user.username, 'X-User-Role': user.role }
    axios.get(`${API}/incidents?status=OPEN`, { headers }).then(r => setIncidents(r.data.incidents || []))
  }

  useEffect(() => { fetchOpen() }, [])

  const handleClose = async () => {
    if (!closeForm.remarks.trim()) { setAlert({ type: 'error', msg: 'Remarks are required' }); return }
    try {
      const headers = { 'X-Token': token, 'X-Username': user.username, 'X-User-Role': user.role }
      await axios.post(`${API}/incidents/${selected}/close`, closeForm, { headers })
      setAlert({ type: 'success', msg: `Incident ${selected} closed` })
      setSelected(null)
      setCloseForm({ remarks: '', resolution_notes: '', status: 'CLOSED' })
      fetchOpen()
    } catch (err) {
      setAlert({ type: 'error', msg: err.response?.data?.detail || 'Failed to close' })
    }
  }

  return (
    <div>
      <div className="page-header"><div><h1 className="page-title">Close Incidents</h1><p className="page-subtitle">Resolve and close open incidents</p></div></div>
      {alert && <div className={`alert alert-${alert.type}`}>{alert.msg}</div>}

      <div className="card">
        <table className="data-table">
          <thead><tr><th>Incident #</th><th>Title</th><th>Severity</th><th>Created By</th><th>Created At</th><th>Action</th></tr></thead>
          <tbody>
            {incidents.map(inc => (
              <tr key={inc.INCIDENT_NUMBER}>
                <td><strong>{inc.INCIDENT_NUMBER}</strong></td>
                <td>{inc.TITLE}</td>
                <td><span className={`badge badge-${inc.SEVERITY?.toLowerCase()}`}>{inc.SEVERITY}</span></td>
                <td>{inc.CREATED_BY}</td>
                <td>{new Date(inc.CREATED_AT).toLocaleDateString()}</td>
                <td><button className="btn btn-danger btn-sm" onClick={() => setSelected(inc.INCIDENT_NUMBER)}>Close</button></td>
              </tr>
            ))}
            {incidents.length === 0 && <tr><td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-light)' }}>No open incidents</td></tr>}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="modal-overlay" onClick={() => setSelected(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3 className="modal-title">Close Incident: {selected}</h3>
            <div className="form-group">
              <label className="form-label">Status</label>
              <select className="form-select" value={closeForm.status} onChange={e => setCloseForm({ ...closeForm, status: e.target.value })}>
                <option value="CLOSED">Closed</option><option value="RESOLVED">Resolved</option><option value="CANCELLED">Cancelled</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Remarks *</label>
              <textarea className="form-textarea" value={closeForm.remarks} onChange={e => setCloseForm({ ...closeForm, remarks: e.target.value })} placeholder="Closing remarks..." />
            </div>
            <div className="form-group">
              <label className="form-label">Resolution Notes</label>
              <textarea className="form-textarea" value={closeForm.resolution_notes} onChange={e => setCloseForm({ ...closeForm, resolution_notes: e.target.value })} placeholder="Technical resolution details..." />
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn btn-primary" onClick={handleClose}>Confirm Close</button>
              <button className="btn btn-outline" onClick={() => setSelected(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ==================== COST DASHBOARD (ADMIN ONLY) ====================
function CostDashboardPage() {
  const { token, user } = useAuth()
  const [costs, setCosts] = useState(null)
  const [breakdown, setBreakdown] = useState([])
  const [dailyTrend, setDailyTrend] = useState([])

  useEffect(() => {
    const headers = { 'X-Token': token, 'X-Username': user.username, 'X-User-Role': user.role }
    axios.get(`${API}/admin/costs/summary`, { headers }).then(r => setCosts(r.data)).catch(() => {})
    axios.get(`${API}/admin/costs/breakdown`, { headers }).then(r => setBreakdown(r.data.data || [])).catch(() => {})
    axios.get(`${API}/admin/costs/daily-trend`, { headers }).then(r => setDailyTrend(r.data.data || [])).catch(() => {})
  }, [])

  const colorMap = { 'WAREHOUSE_METERING': '#234D68', 'SNOWPARK_CONTAINER_SERVICES': '#F66C89', 'STORAGE': '#10b981', 'AUTO_CLUSTERING': '#f59e0b', 'SERVERLESS_TASK': '#8b5cf6' }

  return (
    <div>
      <div className="page-header"><div><h1 className="page-title">Cost Dashboard</h1><p className="page-subtitle">Snowflake resource usage and costs (Last 30 days)</p></div></div>

      {costs && (
        <>
          <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            <div className="kpi-card">
              <div className="kpi-icon" style={{ background: 'rgba(246,108,137,0.1)', color: '#F66C89' }}>💲</div>
              <div><div className="kpi-value">${costs.total_cost_usd}</div><div className="kpi-label">Total Cost (30d)</div></div>
            </div>
            <div className="kpi-card">
              <div className="kpi-icon total">🔢</div>
              <div><div className="kpi-value">{costs.total_credits}</div><div className="kpi-label">Total Credits</div></div>
            </div>
            <div className="kpi-card">
              <div className="kpi-icon" style={{ background: 'rgba(16,185,129,0.1)', color: '#10b981' }}>💾</div>
              <div><div className="kpi-value">{costs.storage?.storage_tb} TB</div><div className="kpi-label">Storage (${costs.storage?.cost_usd}/mo)</div></div>
            </div>
          </div>

          <div className="cost-grid">
            <div className="cost-card">
              <div className="cost-card-header"><h3 className="card-title">Warehouse Costs</h3></div>
              {costs.warehouse?.map((w, i) => (
                <div key={i} style={{ marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                    <span style={{ fontWeight: '500' }}>{w.WAREHOUSE_NAME}</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{w.CREDITS?.toFixed(2)} credits (${w.COST_USD?.toFixed(2)})</span>
                  </div>
                  <div className="cost-bar"><div className="cost-bar-fill" style={{ width: `${Math.min((w.CREDITS / (costs.total_credits || 1)) * 100, 100)}%`, background: '#234D68' }} /></div>
                </div>
              ))}
              {(!costs.warehouse || costs.warehouse.length === 0) && <p style={{ color: 'var(--text-light)', fontSize: '13px' }}>No warehouse usage data</p>}
            </div>

            <div className="cost-card">
              <div className="cost-card-header"><h3 className="card-title">Container Services</h3></div>
              {costs.containers?.map((c, i) => (
                <div key={i} style={{ marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                    <span style={{ fontWeight: '500' }}>{c.SERVICE_NAME || 'SPCS'}</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{c.CREDITS?.toFixed(2)} credits (${c.COST_USD?.toFixed(2)})</span>
                  </div>
                  <div className="cost-bar"><div className="cost-bar-fill" style={{ width: `${Math.min((c.CREDITS / (costs.total_credits || 1)) * 100, 100)}%`, background: '#F66C89' }} /></div>
                </div>
              ))}
              {(!costs.containers || costs.containers.length === 0) && <p style={{ color: 'var(--text-light)', fontSize: '13px' }}>No container usage data</p>}
            </div>

            <div className="cost-card">
              <div className="cost-card-header"><h3 className="card-title">Compute Pool</h3></div>
              {costs.compute_pool?.map((cp, i) => (
                <div key={i} style={{ marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                    <span style={{ fontWeight: '500' }}>{cp.POOL_NAME}</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{cp.CREDITS?.toFixed(2)} credits (${cp.COST_USD?.toFixed(2)})</span>
                  </div>
                  <div className="cost-bar"><div className="cost-bar-fill" style={{ width: `${Math.min((cp.CREDITS / (costs.total_credits || 1)) * 100, 100)}%`, background: '#8b5cf6' }} /></div>
                </div>
              ))}
            </div>

            <div className="cost-card">
              <div className="cost-card-header"><h3 className="card-title">Cost Breakdown by Service</h3></div>
              {breakdown.map((b, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: colorMap[b.SERVICE_TYPE] || '#666' }} />
                    <span style={{ fontSize: '13px' }}>{b.SERVICE_TYPE?.replace(/_/g, ' ')}</span>
                  </div>
                  <span style={{ fontWeight: '600', fontSize: '13px' }}>${b.COST_USD?.toFixed(2)}</span>
                </div>
              ))}
              {breakdown.length === 0 && <p style={{ color: 'var(--text-light)', fontSize: '13px' }}>No breakdown data</p>}
            </div>
          </div>
        </>
      )}

      {!costs && <div className="card"><p style={{ color: 'var(--text-light)' }}>Loading cost data...</p></div>}

      <div className="card">
        <div className="card-header"><h3 className="card-title">Daily Cost Trend</h3></div>
        <table className="data-table">
          <thead><tr><th>Date</th><th>Service Type</th><th>Credits</th><th>Cost (USD)</th></tr></thead>
          <tbody>
            {dailyTrend.slice(0, 20).map((d, i) => (
              <tr key={i}><td>{d.DATE}</td><td>{d.SERVICE_TYPE?.replace(/_/g, ' ')}</td><td>{d.CREDITS?.toFixed(4)}</td><td>${d.COST_USD?.toFixed(2)}</td></tr>
            ))}
            {dailyTrend.length === 0 && <tr><td colSpan="4" style={{ textAlign: 'center', color: 'var(--text-light)' }}>No data available</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ==================== USERS PAGE (ADMIN ONLY) ====================
function UsersPage() {
  const { token, user } = useAuth()
  const [users, setUsers] = useState([])

  useEffect(() => {
    const headers = { 'X-Token': token, 'X-Username': user.username, 'X-User-Role': user.role }
    axios.get(`${API}/admin/users`, { headers }).then(r => setUsers(r.data.users || []))
  }, [])

  return (
    <div>
      <div className="page-header"><div><h1 className="page-title">User Management</h1><p className="page-subtitle">Manage system users</p></div></div>
      <div className="card">
        <table className="data-table">
          <thead><tr><th>Username</th><th>Display Name</th><th>Email</th><th>Role</th><th>Department</th><th>Last Login</th><th>Status</th></tr></thead>
          <tbody>
            {users.map(u => (
              <tr key={u.USERNAME}>
                <td><strong>{u.USERNAME}</strong></td>
                <td>{u.DISPLAY_NAME}</td>
                <td>{u.EMAIL}</td>
                <td><span className={`badge ${u.ROLE === 'ADMIN' ? 'badge-critical' : 'badge-medium'}`}>{u.ROLE}</span></td>
                <td>{u.DEPARTMENT}</td>
                <td>{u.LAST_LOGIN ? new Date(u.LAST_LOGIN).toLocaleString() : 'Never'}</td>
                <td><span className={`badge ${u.IS_ACTIVE ? 'badge-closed' : 'badge-cancelled'}`}>{u.IS_ACTIVE ? 'Active' : 'Inactive'}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ==================== AUDIT PAGE (ADMIN ONLY) ====================
function AuditPage() {
  const { token, user } = useAuth()
  const [logs, setLogs] = useState([])
  const [loginHistory, setLoginHistory] = useState([])

  useEffect(() => {
    const headers = { 'X-Token': token, 'X-Username': user.username, 'X-User-Role': user.role }
    axios.get(`${API}/admin/audit-log`, { headers }).then(r => setLogs(r.data.logs || []))
    axios.get(`${API}/admin/login-history`, { headers }).then(r => setLoginHistory(r.data.history || []))
  }, [])

  return (
    <div>
      <div className="page-header"><div><h1 className="page-title">Audit Log</h1><p className="page-subtitle">System activity and login history</p></div></div>

      <div className="card">
        <div className="card-header"><h3 className="card-title">Activity Log</h3></div>
        <table className="data-table">
          <thead><tr><th>Action</th><th>Entity</th><th>Performed By</th><th>Role</th><th>Timestamp</th></tr></thead>
          <tbody>
            {logs.map(l => (
              <tr key={l.LOG_ID}>
                <td>{l.ACTION}</td>
                <td>{l.ENTITY_ID}</td>
                <td>{l.PERFORMED_BY}</td>
                <td><span className={`badge badge-${l.USER_ROLE?.toLowerCase()}`}>{l.USER_ROLE}</span></td>
                <td>{new Date(l.PERFORMED_AT).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <div className="card-header"><h3 className="card-title">Login History</h3></div>
        <table className="data-table">
          <thead><tr><th>Username</th><th>Login Time</th><th>IP Address</th></tr></thead>
          <tbody>
            {loginHistory.map(l => (
              <tr key={l.LOGIN_ID}>
                <td>{l.USERNAME}</td>
                <td>{new Date(l.LOGIN_AT).toLocaleString()}</td>
                <td>{l.IP_ADDRESS}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
