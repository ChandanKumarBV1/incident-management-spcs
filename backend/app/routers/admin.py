# Admin router - cost tracking, user management, audit (admin-only)
# Co-authored with CoCo
from fastapi import APIRouter, HTTPException, Header
from app.database import execute_query, execute_single

router = APIRouter()


def require_admin(x_user_role: str):
    if x_user_role != "ADMIN":
        raise HTTPException(status_code=403, detail="Admin access required")


@router.get("/costs/summary")
def cost_summary(x_username: str = Header(...), x_user_role: str = Header(...)):
    require_admin(x_user_role)

    # Query Snowflake account usage for real cost data
    warehouse_cost = execute_query("""
        SELECT WAREHOUSE_NAME, SUM(CREDITS_USED) as CREDITS, 
               SUM(CREDITS_USED) * 3.0 as COST_USD
        FROM SNOWFLAKE.ACCOUNT_USAGE.WAREHOUSE_METERING_HISTORY
        WHERE START_TIME >= DATEADD(DAY, -30, CURRENT_TIMESTAMP())
        GROUP BY WAREHOUSE_NAME ORDER BY CREDITS DESC
    """) or []

    storage_cost = execute_single("""
        SELECT AVG(STORAGE_BYTES + STAGE_BYTES + FAILSAFE_BYTES) / POWER(1024, 4) as STORAGE_TB
        FROM SNOWFLAKE.ACCOUNT_USAGE.STORAGE_USAGE
        WHERE USAGE_DATE >= DATEADD(DAY, -30, CURRENT_DATE())
    """)

    compute_pool_cost = execute_query("""
        SELECT 'INCIDENT_APP_POOL' as POOL_NAME, 
               COALESCE(SUM(CREDITS_USED), 0) as CREDITS,
               COALESCE(SUM(CREDITS_USED), 0) * 3.0 as COST_USD
        FROM SNOWFLAKE.ACCOUNT_USAGE.SERVERLESS_TASK_HISTORY
        WHERE START_TIME >= DATEADD(DAY, -30, CURRENT_TIMESTAMP())
    """) or []

    container_cost = execute_query("""
        SELECT SERVICE_NAME, SUM(CREDITS_USED) as CREDITS,
               SUM(CREDITS_USED) * 3.0 as COST_USD
        FROM SNOWFLAKE.ACCOUNT_USAGE.METERING_DAILY_HISTORY
        WHERE SERVICE_TYPE = 'SNOWPARK_CONTAINER_SERVICES'
          AND USAGE_DATE >= DATEADD(DAY, -30, CURRENT_DATE())
        GROUP BY SERVICE_NAME
    """) or []

    total_credits = sum(w.get("CREDITS", 0) or 0 for w in warehouse_cost)
    total_credits += sum(c.get("CREDITS", 0) or 0 for c in container_cost)

    return {
        "total_cost_usd": round(total_credits * 3.0, 2),
        "total_credits": round(total_credits, 4),
        "warehouse": warehouse_cost,
        "storage": {
            "storage_tb": round(storage_cost["STORAGE_TB"], 4) if storage_cost and storage_cost["STORAGE_TB"] else 0,
            "cost_usd": round((storage_cost["STORAGE_TB"] or 0) * 23, 2) if storage_cost else 0,
        },
        "compute_pool": compute_pool_cost,
        "containers": container_cost,
    }


@router.get("/costs/daily-trend")
def cost_daily_trend(x_username: str = Header(...), x_user_role: str = Header(...)):
    require_admin(x_user_role)
    rows = execute_query("""
        SELECT USAGE_DATE as DATE, SERVICE_TYPE, SUM(CREDITS_USED) as CREDITS,
               SUM(CREDITS_USED) * 3.0 as COST_USD
        FROM SNOWFLAKE.ACCOUNT_USAGE.METERING_DAILY_HISTORY
        WHERE USAGE_DATE >= DATEADD(DAY, -30, CURRENT_DATE())
        GROUP BY USAGE_DATE, SERVICE_TYPE ORDER BY USAGE_DATE DESC
    """) or []
    return {"data": rows}


@router.get("/costs/breakdown")
def cost_breakdown(x_username: str = Header(...), x_user_role: str = Header(...)):
    require_admin(x_user_role)
    rows = execute_query("""
        SELECT SERVICE_TYPE, SUM(CREDITS_USED) as CREDITS,
               SUM(CREDITS_USED) * 3.0 as COST_USD
        FROM SNOWFLAKE.ACCOUNT_USAGE.METERING_DAILY_HISTORY
        WHERE USAGE_DATE >= DATEADD(DAY, -30, CURRENT_DATE())
        GROUP BY SERVICE_TYPE ORDER BY CREDITS DESC
    """) or []
    return {"data": rows}


@router.get("/users")
def list_users(x_username: str = Header(...), x_user_role: str = Header(...)):
    require_admin(x_user_role)
    rows = execute_query("SELECT * FROM INCIDENT_MGMT.APP.USERS ORDER BY CREATED_AT DESC")
    return {"users": rows}


@router.get("/audit-log")
def audit_log(x_username: str = Header(...), x_user_role: str = Header(...), limit: int = 50):
    require_admin(x_user_role)
    rows = execute_query(f"""
        SELECT * FROM INCIDENT_MGMT.AUDIT.ACTIVITY_LOG 
        ORDER BY PERFORMED_AT DESC LIMIT {limit}
    """)
    return {"logs": rows}


@router.get("/login-history")
def login_history(x_username: str = Header(...), x_user_role: str = Header(...)):
    require_admin(x_user_role)
    rows = execute_query("""
        SELECT * FROM INCIDENT_MGMT.AUDIT.LOGIN_HISTORY 
        ORDER BY LOGIN_AT DESC LIMIT 50
    """)
    return {"history": rows}
