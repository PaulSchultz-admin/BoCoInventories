"""
conftest.py

Pytest configuration and fixtures for Blueprint Wildlife Database backend tests.
Provides test client setup with isolated temporary database for each test.

Fixtures:
    - app_client: Flask test client with temporary SQLite databases, not logged in
    - client: the same client, logged in as admin
"""

import pytest
import sys
import os
import tempfile

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
from app import create_app
from app import admin_sessions, db_helpers
from app.routes import home_datasets, submissions

@pytest.fixture
def client(app_client):
    """The test client logged in as admin, so routes that change data accept it."""
    app_client.environ_base["HTTP_AUTHORIZATION"] = f"Bearer {admin_sessions.create_token()}"
    return app_client


@pytest.fixture
def app_client(tmp_path, monkeypatch):
    """Create test client with isolated temporary databases (not logged in).
    
    Yields:
        Flask test client connected to temporary SQLite database
        
    Cleanup:
        Temporary database file is deleted after test completes
    """
    # Everything kept outside DATABASE goes to a temporary folder too: tests must
    # never reach the real files under data/ (submissions, home page settings,
    # display lists, admin sessions).
    data = tmp_path / "data"
    data.mkdir()
    monkeypatch.setattr(db_helpers, "DATA_FOLDER", str(data))
    monkeypatch.setattr(submissions, "SUBMISSIONS_FOLDER", str(data / "submissions"))
    monkeypatch.setattr(submissions, "PHOTOS_FOLDER", str(data / "submissions" / "photos"))
    monkeypatch.setattr(submissions, "DB_PATH", str(data / "submissions" / "submissions.db"))
    monkeypatch.setattr(home_datasets, "HOME_DATASETS_PATH", str(data / "home" / "home_datasets.json"))
    monkeypatch.setattr(admin_sessions, "DB_PATH", str(data / "admin_sessions.db"))
    admin_sessions.init_db()
    db_fd, db_path = tempfile.mkstemp(suffix='.db', dir=data)
    app = create_app({
        'TESTING': True,
        'DATABASE': db_path,
        'IMAGE_UPLOAD_FOLDER': str(data / 'uploaded_images'),
    })

    with app.test_client() as client:
        with app.app_context():
            db_helpers.init_db()
        yield client

    # Cleanup: close file descriptor and remove temporary database
    os.close(db_fd)
    os.unlink(db_path)