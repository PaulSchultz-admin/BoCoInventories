# init.py
import logging

from flask import Flask, jsonify, request
from flask_cors import CORS
from app.routes.wildlife import wildlife_bp
from app.routes.categories import categories_bp
from app.routes.images import images_bp
from app.routes.auth import auth_bp
from app.routes.content import content_bp
from app.routes.location_photos import location_photos_bp
from app.routes.display_list import display_list_bp
from app.routes.home_datasets import home_datasets_bp, read_disabled
from app.routes.submissions import submissions_bp
from app.db_helpers import NON_DATASET_FOLDERS
from app.routes.flight_times import flight_times_bp
from app import admin_sessions
from werkzeug.middleware.proxy_fix import ProxyFix

import os
from dotenv import load_dotenv

load_dotenv()

# Backend modules log routine activity (DB queries, image lookups, etc.) at
# DEBUG level instead of printing unconditionally. Quiet by default; set
# LOG_LEVEL=DEBUG to see it all again. Scoped to our own "app.*" loggers (with
# propagate=False) rather than logging.basicConfig(), which would also swallow
# Flask/Werkzeug's own request/startup logging into this format.
logger = logging.getLogger(__name__)
if not logger.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(levelname)s:%(name)s: %(message)s"))
    logger.addHandler(_handler)
logger.setLevel(os.getenv("LOG_LEVEL", "WARNING").upper())
logger.propagate = False


def _normalize_dataset_name(name: str) -> str:
    return name.strip().lower().replace(" ", "_")


def _discover_dataset_configs(base_dir: str) -> dict[str, dict[str, str]]:
    dataset_configs: dict[str, dict[str, str]] = {}

    for entry in os.scandir(base_dir):
        if not entry.is_dir() or entry.name in NON_DATASET_FOLDERS:
            continue
        db_path = os.path.join(entry.path, "database.db")
        if not os.path.isfile(db_path):
            continue

        key = _normalize_dataset_name(entry.name)
        dataset_configs[key] = {
            "name": entry.name,
            "db_path": db_path,
            "image_upload_folder": os.path.join(entry.path, "uploaded_images"),
        }

    return dataset_configs


def create_app(test_config=None):
    root_dir = os.path.dirname(os.path.dirname(__file__))
    data_dir = os.path.join(root_dir, "data")

    app = Flask(__name__)
    app.wsgi_app = ProxyFix(app.wsgi_app, x_proto=1, x_host=1)
    # Serve routes with or without their trailing slash instead of redirecting.
    # Admin requests carry an Authorization header, so the browser sends a CORS
    # preflight first, and a preflight can't follow a redirect: e.g.
    # /api/get-wildlife?dataset=... would fail in admin mode.
    app.url_map.strict_slashes = False

    # Called here (rather than gated behind `if __name__ == "__main__"` in
    # main.py like db_helpers.init_all_dbs()) because gunicorn imports
    # `main:app` directly, which skips that block entirely — this needs to
    # run unconditionally on import so every worker process ends up with the
    # AdminTokens table.
    admin_sessions.init_db()

    # Set default config
    app.config.from_mapping(
        SECRET_KEY=os.getenv("SECRET_KEY", "dev"),
        DATABASE=os.path.join(data_dir, "butterflies", "database.db"),
        IMAGE_UPLOAD_FOLDER=os.path.join(data_dir, "butterflies", "uploaded_images"),
        DATASET_CONFIGS={},
        DEFAULT_DATASET=None,
    )

    # Override with test config if provided
    if test_config is not None:
        app.config.update(test_config)

    # Auto-discover dataset folders for normal runtime; keep tests simple when DATABASE is explicitly overridden.
    if not app.config.get("DATASET_CONFIGS"):
        if test_config is not None and "DATABASE" in test_config:
            app.config["DATASET_CONFIGS"] = {}
        else:
            app.config["DATASET_CONFIGS"] = _discover_dataset_configs(data_dir)

    if app.config["DATASET_CONFIGS"] and not app.config.get("DEFAULT_DATASET"):
        if "butterflies" in app.config["DATASET_CONFIGS"]:
            app.config["DEFAULT_DATASET"] = "butterflies"
        else:
            app.config["DEFAULT_DATASET"] = sorted(
                app.config["DATASET_CONFIGS"].keys()
            )[0]

    # Enable CORS for frontend. Vite picks the next free port (3000, 3001, ...)
    # when something else already holds 3000, so any localhost/127.0.0.1 port
    # is allowed in dev rather than hardcoding 3000; FRONTEND_URL covers prod.
    cors_origins = [r"^http://localhost:\d+$", r"^http://127\.0\.0\.1:\d+$"]
    frontend_url = os.getenv("FRONTEND_URL")
    if frontend_url:
        cors_origins.append(frontend_url)
    CORS(
        app,
        origins=cors_origins,
        supports_credentials=True,
    )
    logger.debug("CORS enabled for all routes.")

    # Every request that could change something needs a valid admin token,
    # unless its endpoint is listed here as open to the public. New routes are
    # therefore protected without having to remember a check of their own.
    public_write_endpoints = {
        "auth.admin_login",
        "auth.admin_verify",
        "auth.admin_logout",
        "submissions.create_submission",
        "submissions.lookup_submissions",
    }

    @app.before_request
    def require_admin_for_changes():
        if request.method in ("GET", "HEAD", "OPTIONS"):
            return None
        # No endpoint means no such route: let Flask answer 404/405/redirect.
        if request.endpoint is None or request.endpoint in public_write_endpoints:
            return None
        auth_header = request.headers.get("Authorization", "")
        token = auth_header[len("Bearer "):] if auth_header.startswith("Bearer ") else None
        if admin_sessions.is_valid_token(token):
            return None
        return (
            jsonify(
                {
                    "error": "Admin login required. If you were logged in, your login "
                    "has expired: log in again in another tab, then retry here."
                }
            ),
            401,
        )

    @app.before_request
    def validate_dataset():
        dataset = request.args.get("dataset")
        if not dataset:
            return None
        dataset_key = _normalize_dataset_name(dataset)
        if dataset_key not in app.config["DATASET_CONFIGS"]:
            return (
                jsonify(
                    {
                        "error": f"Unknown dataset '{dataset}'",
                        "available_datasets": sorted(
                            app.config["DATASET_CONFIGS"].keys()
                        ),
                    }
                ),
                400,
            )
        return None

    # A dataset disabled on the home page (data/home/home_datasets.json) is
    # refused to anyone without a valid admin token, so its data can't be
    # reached by calling the API directly. The token comes from the usual
    # "Authorization: Bearer" header, or an admin_token query param for image
    # URLs used in <img> tags, which can't send headers. A request with no
    # dataset param is checked against the default dataset it falls back to.
    # Left open: photo submissions (not part of any dataset), login, the
    # dataset lists the site needs to know what's disabled, and /api/get-image/<filename>, which searches every dataset
    # and whose random 32-hex-digit filenames are only revealed by the refused
    # listing routes.
    open_blueprints = {"auth", "home_datasets", "submissions"}
    open_endpoints = {"get_datasets", "images.get_image"}

    @app.before_request
    def refuse_disabled_dataset():
        if request.method == "OPTIONS" or request.endpoint is None:
            return None
        if request.blueprint in open_blueprints or request.endpoint in open_endpoints:
            return None
        dataset = request.args.get("dataset") or app.config.get("DEFAULT_DATASET")
        if not dataset:
            return None
        dataset_key = _normalize_dataset_name(dataset)
        if dataset_key not in read_disabled():
            return None
        auth_header = request.headers.get("Authorization", "")
        token = auth_header[len("Bearer "):] if auth_header.startswith("Bearer ") else request.args.get("admin_token")
        if admin_sessions.is_valid_token(token):
            return None
        return jsonify({"error": f"Dataset '{dataset_key}' is not available"}), 403

    @app.get("/api/datasets/")
    def get_datasets():
        return (
            jsonify(
                {
                    "default_dataset": app.config.get("DEFAULT_DATASET"),
                    "datasets": sorted(app.config["DATASET_CONFIGS"].keys()),
                }
            ),
            200,
        )

    # Register blueprints
    app.register_blueprint(wildlife_bp)
    app.register_blueprint(categories_bp)
    app.register_blueprint(images_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(content_bp)
    app.register_blueprint(location_photos_bp)
    app.register_blueprint(display_list_bp)
    app.register_blueprint(home_datasets_bp)
    app.register_blueprint(submissions_bp)
    app.register_blueprint(flight_times_bp)

    return app
