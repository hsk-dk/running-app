import os
from dotenv import load_dotenv

load_dotenv()


class Settings:
    APP_BASE_URL = os.getenv("APP_BASE_URL", "http://localhost")
    APP_TIMEZONE = os.getenv("APP_TIMEZONE", "Europe/Copenhagen")
    DATABASE_PATH = os.getenv("DATABASE_PATH", "/data/running.db")
    CORS_ORIGINS = [x.strip() for x in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")]

    # Who is the caller? "none": a single local user (development, or one-person use behind nothing).
    # "proxy": identity comes from the Authentik forward-auth headers, accepted only from TRUSTED_PROXIES.
    AUTH_MODE = os.getenv("AUTH_MODE", "none").lower()
    TRUSTED_PROXIES = [x.strip() for x in os.getenv("TRUSTED_PROXIES", "").split(",") if x.strip()]
    # Optional second lock: the proxy must also send this value in X-Running-Proxy-Secret, so that an address inside
    # TRUSTED_PROXIES is not enough to claim to be somebody.
    AUTH_PROXY_SECRET = os.getenv("AUTH_PROXY_SECRET", "").strip()
    AUTH_ADMIN_GROUPS = [x.strip() for x in os.getenv("AUTH_ADMIN_GROUPS", "homelab-admins").split(",") if x.strip()]
    AUTH_FAMILY_GROUPS = [x.strip() for x in os.getenv("AUTH_FAMILY_GROUPS", "homelab-family").split(",") if x.strip()]
    # The Authentik username that owns the data that existed before users were added. Empty: the first admin to sign in.
    # Technical accounts (for example Authentik's default admin) may sign in but are not family members: they are left out
    # of the family page, the goal and the parents' list, and they never take over data from before users existed.
    AUTH_HIDDEN_USERNAMES = [x.strip().lower() for x in os.getenv("AUTH_HIDDEN_USERNAMES", "akadmin").split(",") if x.strip()]
    AUTH_OWNER_USERNAME = os.getenv("AUTH_OWNER_USERNAME", "")
    # Signs the OAuth state. If empty, a random key is generated at start (state then dies on restart).
    APP_SECRET_KEY = os.getenv("APP_SECRET_KEY", "")
    # Family members can choose to share an overview or their runs with each other. Switch off to disable.
    FAMILY_SHARING_ENABLED = os.getenv("FAMILY_SHARING_ENABLED", "true").lower() in ("1", "true", "yes")

    # How often (in minutes) the app fetches new runs and the plan for everyone with a connected source. 0 switches it off.
    SYNC_INTERVAL_MINUTES = int(os.getenv("SYNC_INTERVAL_MINUTES", "30") or 0)
    # Satellite imagery for the route films. Danish aerial photos need a (free) API key from datafordeler.dk; without it
    # (and outside Denmark) Esri World Imagery is used. Danish tiles are cached here, by default next to the database.
    DATAFORDELER_API_KEY = os.getenv("DATAFORDELER_API_KEY", "").strip()
    TILE_CACHE_DIR = os.getenv("TILE_CACHE_DIR", "") or os.path.join(os.path.dirname(DATABASE_PATH), "tiles")
    SMASHRUN_CLIENT_ID = os.getenv("SMASHRUN_CLIENT_ID", "")
    SMASHRUN_CLIENT_SECRET = os.getenv("SMASHRUN_CLIENT_SECRET", "")
    SMASHRUN_REDIRECT_URI = os.getenv("SMASHRUN_REDIRECT_URI", "")


settings = Settings()
