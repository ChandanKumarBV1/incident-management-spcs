# Audit logging middleware
# Co-authored with CoCo
import json
import time
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from app.database import get_connection


class AuditMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        start_time = time.time()
        response = await call_next(request)
        duration = time.time() - start_time

        if request.method in ("POST", "PATCH", "PUT", "DELETE"):
            try:
                username = request.headers.get("X-Username", "SYSTEM")
                role = request.headers.get("X-User-Role", "UNKNOWN")
                conn = get_connection()
                cur = conn.cursor()
                cur.execute(
                    """INSERT INTO INCIDENT_MGMT.AUDIT.ACTIVITY_LOG 
                    (ACTION, ENTITY_TYPE, ENTITY_ID, PERFORMED_BY, USER_ROLE, DETAILS)
                    VALUES (%s, %s, %s, %s, %s, PARSE_JSON(%s))""",
                    (
                        f"{request.method} {request.url.path}",
                        "API",
                        request.url.path,
                        username,
                        role,
                        json.dumps({"duration_ms": round(duration * 1000), "status": response.status_code}),
                    ),
                )
                conn.commit()
                conn.close()
            except Exception:
                pass

        return response
