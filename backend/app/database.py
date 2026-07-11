# Database connection module for Snowflake
# Co-authored with CoCo
import os
import snowflake.connector


def get_connection():
    token_path = "/snowflake/session/token"
    if os.path.exists(token_path):
        with open(token_path, "r") as f:
            token = f.read().strip()
        # In SPCS, SNOWFLAKE_HOST is auto-injected by the platform
        host = os.environ.get("SNOWFLAKE_HOST")
        account = os.environ.get("SNOWFLAKE_ACCOUNT", "ft66473")
        conn_params = {
            "account": account,
            "token": token,
            "authenticator": "oauth",
            "database": "INCIDENT_MGMT",
            "schema": "APP",
            "warehouse": "COMPUTE_WH",
        }
        if host:
            conn_params["host"] = host
        return snowflake.connector.connect(**conn_params)
    return snowflake.connector.connect(
        account=os.environ.get("SNOWFLAKE_ACCOUNT", "ft66473"),
        user=os.environ.get("SNOWFLAKE_USER"),
        password=os.environ.get("SNOWFLAKE_PASSWORD"),
        database="INCIDENT_MGMT",
        schema="APP",
        warehouse="COMPUTE_WH",
    )


def execute_query(sql, params=None, fetch=True):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(sql, params)
        if fetch:
            columns = [desc[0] for desc in cur.description]
            rows = cur.fetchall()
            return [dict(zip(columns, row)) for row in rows]
        conn.commit()
        return None
    finally:
        conn.close()


def execute_single(sql, params=None):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(sql, params)
        columns = [desc[0] for desc in cur.description]
        row = cur.fetchone()
        if row:
            return dict(zip(columns, row))
        return None
    finally:
        conn.close()
