# Enterprise Incident Management - FastAPI Backend
# Co-authored with CoCo
import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers import incidents, dashboard, admin, auth
from app.middleware.audit import AuditMiddleware

app = FastAPI(
    title="Incident Management API",
    version="2.0.0",
    description="Enterprise Incident Management System",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_middleware(AuditMiddleware)

app.include_router(auth.router, prefix="/api/auth", tags=["Authentication"])
app.include_router(incidents.router, prefix="/api/incidents", tags=["Incidents"])
app.include_router(dashboard.router, prefix="/api/dashboard", tags=["Dashboard"])
app.include_router(admin.router, prefix="/api/admin", tags=["Admin"])


@app.get("/health")
def health():
    return {"status": "healthy", "version": "2.0.0"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
