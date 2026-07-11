# Enterprise Incident Management System

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                Snowpark Container Services                    │
│                                                              │
│  ┌───────────────┐    /api/    ┌──────────────────────────┐ │
│  │   Frontend    │ ──────────▶ │       Backend            │ │
│  │ React + Nginx │             │   FastAPI + Snowflake    │ │
│  │  Port 3000    │             │      Port 8000           │ │
│  └───────────────┘             └────────────┬─────────────┘ │
│        ▲ public                             │ OAuth         │
└────────┼────────────────────────────────────┼───────────────┘
         │                                    ▼
    End Users                        ┌─────────────────┐
                                     │  Snowflake DB   │
                                     │  INCIDENT_MGMT  │
                                     │  ├── APP        │
                                     │  ├── AUDIT      │
                                     │  └── COST       │
                                     └─────────────────┘
```

## Project Structure

```
├── backend/
│   ├── main.py                    # FastAPI entry point
│   ├── app/
│   │   ├── database.py            # Snowflake connection (OAuth in SPCS)
│   │   ├── models/schemas.py      # Pydantic request/response models
│   │   ├── middleware/audit.py    # Auto-audit all write operations
│   │   └── routers/
│   │       ├── auth.py            # Login/logout, token management
│   │       ├── incidents.py       # CRUD + close (role-based)
│   │       ├── dashboard.py       # KPIs, trends, distributions
│   │       └── admin.py           # Cost tracking, user mgmt, audit
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── main.jsx              # React entry point
│   │   ├── App.jsx               # All pages in single file (7 components)
│   │   └── index.css             # Theme (dark teal + coral accent)
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── nginx.conf
│   └── Dockerfile
├── deployment/
│   └── service_spec.yaml          # SPCS container spec
├── sql/
│   └── setup.sql                  # Complete DDL (tables, roles, users, infra)
├── .github/workflows/
│   └── deploy.yml                 # CI/CD: build images + deploy to SPCS
└── SupportingFiles/               # Theme & UI reference images
```

## Roles & Access Control

| Role | Can Create | Can View | Can Close | Cost Dashboard | Audit |
|------|-----------|----------|-----------|----------------|-------|
| VIEWER | ✅ | ✅ | ❌ | ❌ | ❌ |
| ADMIN | ✅ | ✅ | ✅ | ✅ | ✅ |

**Test Accounts:**
- `INCIDENT_VIEWER_USER` / `ViewerPass123!` → INCIDENT_VIEWER role
- `INCIDENT_ADMIN_USER` / `AdminPass123!` → INCIDENT_ADMIN role

## Theme Colors (from AdobeColor palette)

| Color | Hex | Usage |
|-------|-----|-------|
| Dark Teal | #013440 | Sidebar background |
| Blue Teal | #234D68 | Primary actions |
| Slate | #566B81 | Secondary text |
| Coral | #F66C89 | Accent, active states |
| Pink | #F27798 | Hover states |

## How Files Interact

1. **User opens app** → Nginx (port 3000) serves React static build
2. **React calls API** → Nginx proxies `/api/*` to FastAPI (port 8000)
3. **FastAPI authenticates** → Validates token from `auth.py` token store
4. **FastAPI queries DB** → Uses `database.py` with SPCS OAuth token
5. **Audit middleware** → Every POST/PATCH/PUT/DELETE logged to AUDIT schema
6. **Role enforcement** → Headers `X-User-Role` checked per endpoint

## Deployment Steps

### 1. Run SQL Setup
Execute `sql/setup.sql` in Snowflake (creates DB, tables, roles, users, infra)

### 2. Configure GitHub Secrets
- `SNOWFLAKE_ACCOUNT`: ft66473
- `SNOWFLAKE_USER`: your admin username
- `SNOWFLAKE_PASSWORD`: your password
- `SNOWFLAKE_REGISTRY_URL`: (from SHOW IMAGE REPOSITORIES)

### 3. Push to GitHub
```bash
git init && git add . && git commit -m "Initial commit"
git remote add origin <your-repo-url>
git push -u origin main
```
GitHub Actions will automatically build images and deploy.

### 4. Manual Deploy (alternative)
```bash
# Get registry URL
# SHOW IMAGE REPOSITORIES LIKE 'INCIDENT_APP_REPO' IN SCHEMA INCIDENT_MGMT.APP;

docker login <registry_url> -u <user>
cd backend && docker build --platform linux/amd64 -t <registry_url>/backend:latest . && docker push <registry_url>/backend:latest
cd ../frontend && docker build --platform linux/amd64 -t <registry_url>/frontend:latest . && docker push <registry_url>/frontend:latest
```

### 5. Access App
```sql
SHOW ENDPOINTS IN SERVICE INCIDENT_MGMT.APP.INCIDENT_MANAGEMENT_SERVICE;
```

## API Endpoints

| Method | Path | Role | Description |
|--------|------|------|-------------|
| POST | /api/auth/login | Public | Login |
| POST | /api/auth/logout | Any | Logout |
| GET | /api/auth/me | Any | Current user |
| POST | /api/incidents | VIEWER+ | Create incident |
| GET | /api/incidents | VIEWER+ | List (filterable, paginated) |
| GET | /api/incidents/:id | VIEWER+ | Get single |
| PATCH | /api/incidents/:id | ADMIN | Update fields |
| POST | /api/incidents/:id/close | ADMIN | Close with remarks |
| GET | /api/dashboard/kpis | VIEWER+ | KPI metrics |
| GET | /api/dashboard/trend | VIEWER+ | Daily trend |
| GET | /api/dashboard/severity-distribution | VIEWER+ | By severity |
| GET | /api/admin/costs/summary | ADMIN | Cost breakdown |
| GET | /api/admin/costs/daily-trend | ADMIN | Daily costs |
| GET | /api/admin/users | ADMIN | All users |
| GET | /api/admin/audit-log | ADMIN | Activity log |
