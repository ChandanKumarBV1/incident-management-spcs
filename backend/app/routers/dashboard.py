# Dashboard router - KPIs and metrics
# Co-authored with CoCo
from fastapi import APIRouter, Header
from app.database import execute_query, execute_single

router = APIRouter()


@router.get("/kpis")
def get_kpis(x_username: str = Header(...), x_user_role: str = Header(...)):
    total = execute_single("SELECT COUNT(*) as CNT FROM INCIDENT_MGMT.APP.INCIDENTS")
    open_count = execute_single("SELECT COUNT(*) as CNT FROM INCIDENT_MGMT.APP.INCIDENTS WHERE STATUS = 'OPEN'")
    closed = execute_single("SELECT COUNT(*) as CNT FROM INCIDENT_MGMT.APP.INCIDENTS WHERE STATUS IN ('CLOSED','RESOLVED')")
    in_progress = execute_single("SELECT COUNT(*) as CNT FROM INCIDENT_MGMT.APP.INCIDENTS WHERE STATUS = 'IN_PROGRESS'")

    avg_resolution = execute_single("""
        SELECT AVG(TIMESTAMPDIFF(HOUR, CREATED_AT, CLOSED_AT)) as AVG_HOURS
        FROM INCIDENT_MGMT.APP.INCIDENTS WHERE CLOSED_AT IS NOT NULL
    """)

    sla_breach = execute_single("SELECT COUNT(*) as CNT FROM INCIDENT_MGMT.APP.INCIDENTS WHERE SLA_BREACH = TRUE")

    return {
        "total_incidents": total["CNT"] if total else 0,
        "open_incidents": open_count["CNT"] if open_count else 0,
        "closed_incidents": closed["CNT"] if closed else 0,
        "in_progress": in_progress["CNT"] if in_progress else 0,
        "avg_resolution_hours": round(avg_resolution["AVG_HOURS"], 1) if avg_resolution and avg_resolution["AVG_HOURS"] else 0,
        "sla_breaches": sla_breach["CNT"] if sla_breach else 0,
    }


@router.get("/severity-distribution")
def severity_distribution(x_username: str = Header(...), x_user_role: str = Header(...)):
    rows = execute_query("""
        SELECT SEVERITY, COUNT(*) as COUNT 
        FROM INCIDENT_MGMT.APP.INCIDENTS GROUP BY SEVERITY ORDER BY COUNT DESC
    """)
    return {"data": rows}


@router.get("/trend")
def incident_trend(x_username: str = Header(...), x_user_role: str = Header(...)):
    rows = execute_query("""
        SELECT DATE(CREATED_AT) as DATE, COUNT(*) as CREATED,
               SUM(CASE WHEN STATUS IN ('CLOSED','RESOLVED') THEN 1 ELSE 0 END) as RESOLVED
        FROM INCIDENT_MGMT.APP.INCIDENTS
        GROUP BY DATE(CREATED_AT) ORDER BY DATE DESC LIMIT 30
    """)
    return {"data": rows}


@router.get("/priority-breakdown")
def priority_breakdown(x_username: str = Header(...), x_user_role: str = Header(...)):
    rows = execute_query("""
        SELECT PRIORITY, STATUS, COUNT(*) as COUNT
        FROM INCIDENT_MGMT.APP.INCIDENTS GROUP BY PRIORITY, STATUS ORDER BY PRIORITY
    """)
    return {"data": rows}


@router.get("/recent-activity")
def recent_activity(x_username: str = Header(...), x_user_role: str = Header(...)):
    rows = execute_query("""
        SELECT ACTION, ENTITY_ID, PERFORMED_BY, PERFORMED_AT, USER_ROLE
        FROM INCIDENT_MGMT.AUDIT.ACTIVITY_LOG
        ORDER BY PERFORMED_AT DESC LIMIT 20
    """)
    return {"data": rows}
