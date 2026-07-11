# Incidents router - CRUD operations with role-based access
# Co-authored with CoCo
import json
from fastapi import APIRouter, HTTPException, Header, Query
from typing import Optional
from app.models.schemas import IncidentCreate, IncidentClose, IncidentUpdate
from app.database import execute_query, execute_single, get_connection

router = APIRouter()


def require_role(x_user_role: str, required: list):
    if x_user_role not in required:
        raise HTTPException(status_code=403, detail=f"Requires role: {required}")


@router.post("")
def create_incident(
    incident: IncidentCreate,
    x_username: str = Header(...),
    x_user_role: str = Header(...),
):
    require_role(x_user_role, ["VIEWER", "ADMIN"])
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT INCIDENT_MGMT.APP.INCIDENT_SEQ.NEXTVAL")
        seq = cur.fetchone()[0]
        inc_number = f"INC{seq:07d}"

        cur.execute(
            """INSERT INTO INCIDENT_MGMT.APP.INCIDENTS 
            (INCIDENT_NUMBER, TITLE, DESCRIPTION, SEVERITY, PRIORITY, CATEGORY, ASSIGNED_TO, CREATED_BY, STATUS)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'OPEN')""",
            (inc_number, incident.title, incident.description, incident.severity,
             incident.priority, incident.category, incident.assigned_to, x_username),
        )
        conn.commit()

        # Audit log
        cur.execute(
            """INSERT INTO INCIDENT_MGMT.AUDIT.ACTIVITY_LOG 
            (ACTION, ENTITY_TYPE, ENTITY_ID, PERFORMED_BY, USER_ROLE, DETAILS)
            VALUES ('CREATE_INCIDENT', 'INCIDENT', %s, %s, %s, PARSE_JSON(%s))""",
            (inc_number, x_username, x_user_role, json.dumps({"title": incident.title, "severity": incident.severity})),
        )
        conn.commit()

        result = execute_single(
            "SELECT * FROM INCIDENT_MGMT.APP.INCIDENTS WHERE INCIDENT_NUMBER = %s", (inc_number,)
        )
        return {"message": "Incident created", "incident": result}
    finally:
        conn.close()


@router.get("")
def list_incidents(
    status: Optional[str] = None,
    severity: Optional[str] = None,
    priority: Optional[str] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    x_username: str = Header(...),
    x_user_role: str = Header(...),
):
    offset = (page - 1) * limit
    conditions = []
    params = []

    if status:
        conditions.append("STATUS = %s")
        params.append(status.upper())
    if severity:
        conditions.append("SEVERITY = %s")
        params.append(severity.upper())
    if priority:
        conditions.append("PRIORITY = %s")
        params.append(priority.upper())

    where = f"WHERE {' AND '.join(conditions)}" if conditions else ""

    total = execute_single(f"SELECT COUNT(*) as CNT FROM INCIDENT_MGMT.APP.INCIDENTS {where}", params or None)
    rows = execute_query(
        f"SELECT * FROM INCIDENT_MGMT.APP.INCIDENTS {where} ORDER BY CREATED_AT DESC LIMIT %s OFFSET %s",
        params + [limit, offset],
    )
    return {"incidents": rows, "total": total["CNT"] if total else 0, "page": page, "limit": limit}


@router.get("/{incident_number}")
def get_incident(incident_number: str, x_username: str = Header(...), x_user_role: str = Header(...)):
    result = execute_single(
        "SELECT * FROM INCIDENT_MGMT.APP.INCIDENTS WHERE INCIDENT_NUMBER = %s", (incident_number,)
    )
    if not result:
        raise HTTPException(status_code=404, detail="Incident not found")
    return {"incident": result}


@router.patch("/{incident_number}")
def update_incident(
    incident_number: str,
    data: IncidentUpdate,
    x_username: str = Header(...),
    x_user_role: str = Header(...),
):
    require_role(x_user_role, ["ADMIN"])
    existing = execute_single(
        "SELECT * FROM INCIDENT_MGMT.APP.INCIDENTS WHERE INCIDENT_NUMBER = %s", (incident_number,)
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Incident not found")

    updates = []
    params = []
    for field, value in data.dict(exclude_unset=True).items():
        if value is not None:
            updates.append(f"{field.upper()} = %s")
            params.append(value)

    if not updates:
        raise HTTPException(status_code=400, detail="No fields to update")

    updates.append("UPDATED_BY = %s")
    params.append(x_username)
    updates.append("UPDATED_AT = CURRENT_TIMESTAMP()")
    params.append(incident_number)

    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            f"UPDATE INCIDENT_MGMT.APP.INCIDENTS SET {', '.join(updates)} WHERE INCIDENT_NUMBER = %s",
            params,
        )
        conn.commit()
    finally:
        conn.close()

    result = execute_single(
        "SELECT * FROM INCIDENT_MGMT.APP.INCIDENTS WHERE INCIDENT_NUMBER = %s", (incident_number,)
    )
    return {"message": "Incident updated", "incident": result}


@router.post("/{incident_number}/close")
def close_incident(
    incident_number: str,
    data: IncidentClose,
    x_username: str = Header(...),
    x_user_role: str = Header(...),
):
    require_role(x_user_role, ["ADMIN"])
    existing = execute_single(
        "SELECT STATUS FROM INCIDENT_MGMT.APP.INCIDENTS WHERE INCIDENT_NUMBER = %s", (incident_number,)
    )
    if not existing:
        raise HTTPException(status_code=404, detail="Incident not found")
    if existing["STATUS"] in ("CLOSED", "RESOLVED"):
        raise HTTPException(status_code=400, detail="Incident already closed")

    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """UPDATE INCIDENT_MGMT.APP.INCIDENTS 
            SET STATUS = %s, REMARKS = %s, RESOLUTION_NOTES = %s,
                CLOSED_BY = %s, CLOSED_AT = CURRENT_TIMESTAMP(), UPDATED_BY = %s, UPDATED_AT = CURRENT_TIMESTAMP()
            WHERE INCIDENT_NUMBER = %s""",
            (data.status, data.remarks, data.resolution_notes, x_username, x_username, incident_number),
        )
        cur.execute(
            """INSERT INTO INCIDENT_MGMT.AUDIT.ACTIVITY_LOG 
            (ACTION, ENTITY_TYPE, ENTITY_ID, PERFORMED_BY, USER_ROLE, DETAILS)
            VALUES ('CLOSE_INCIDENT', 'INCIDENT', %s, %s, %s, PARSE_JSON(%s))""",
            (incident_number, x_username, x_user_role, json.dumps({"status": data.status, "remarks": data.remarks})),
        )
        conn.commit()
    finally:
        conn.close()

    result = execute_single(
        "SELECT * FROM INCIDENT_MGMT.APP.INCIDENTS WHERE INCIDENT_NUMBER = %s", (incident_number,)
    )
    return {"message": "Incident closed", "incident": result}
