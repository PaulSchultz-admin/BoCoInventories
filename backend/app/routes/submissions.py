"""
submissions.py

API routes for photo submissions from the public: someone agrees to the
Contributor License Agreement on the home Submissions and permissions page,
then uploads a photo for an admin to review.

Submissions live in their own folder, data/submissions/ (a submissions.db
plus a photos/ folder), not in a dataset. upload_data.py replaces a whole
dataset folder on Render when it syncs one, so anything stored in a dataset
(e.g. "home") would wipe the submissions made on the live site. The photos
are not served by /api/get-image. Admins see them all; anyone else sees only
the ones a lookup by email returns (View copyright info). That lookup is
email-only by the site owner's choice: whoever knows a contributor's email can
see that contributor's submissions.

Routes include:
    - POST /api/submissions/: Submit a photo (public)
    - GET /api/submissions/: List submissions, newest first (admin only)
    - POST /api/submissions/lookup: Submissions made with a given email, with
      each photo's EXIF (public)
    - GET /api/submissions/<id>/photo: The submitted photo file (admin only)
    - GET /api/submissions/photo/<filename>: A photo by the random filename a
      lookup returned (public; the filename itself is the access key)
    - POST /api/submissions/<id>/added: Record that an admin added the photo
      to a species in a dataset (admin only)
    - DELETE /api/submissions/<id>: Delete a submission and its photo (admin only)
"""

import os
import sqlite3
import warnings
from datetime import datetime, timezone
from exif import Image as ExifImage
from flask import Blueprint, request, jsonify, send_from_directory
from app import db_helpers
from app.routes.auth import is_valid_token
from app.utils import save_file

submissions_bp = Blueprint("submissions", __name__)

SUBMISSIONS_FOLDER = os.path.join(db_helpers.DATA_FOLDER, "submissions")
PHOTOS_FOLDER = os.path.join(SUBMISSIONS_FOLDER, "photos")
DB_PATH = os.path.join(SUBMISSIONS_FOLDER, "submissions.db")

MAX_PHOTO_BYTES = 25 * 1024 * 1024
# Text fields are trimmed to these lengths, so a bad request can't store
# arbitrarily large strings.
FIELD_LIMITS = {
    "name": 200,
    "email": 200,
    "species": 200,
    "location": 300,
    "date_taken": 50,
    "notes": 2000,
}
# The agreement text itself can be long; it's kept as a record of exactly
# what the contributor agreed to.
MAX_AGREEMENT_CHARS = 20000

ADDED_COLUMNS = {
    "added_dataset": "TEXT",
    "added_wildlife_id": "INTEGER",
    "added_wildlife_name": "TEXT",
    "added_image_id": "INTEGER",
    "added_at": "TEXT",
}


def _connect():
    """Opens submissions.db, creating the folder and table on first use (the
    production server never runs init_all_dbs, so this can't rely on it)."""
    os.makedirs(PHOTOS_FOLDER, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS Submissions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          submitted_at TEXT NOT NULL,
          name TEXT NOT NULL,
          email TEXT NOT NULL,
          species TEXT NOT NULL DEFAULT '',
          location TEXT NOT NULL DEFAULT '',
          date_taken TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          filename TEXT NOT NULL,
          original_filename TEXT NOT NULL DEFAULT '',
          agreement_text TEXT NOT NULL,
          agreed_at TEXT NOT NULL
        )
        """
    )
    # Where an admin added the photo to the site, if they have (see
    # mark_submission_added). Added after the table first shipped, so existing
    # databases get the columns here.
    columns = {row[1] for row in conn.execute("PRAGMA table_info(Submissions)")}
    for column, definition in ADDED_COLUMNS.items():
        if column not in columns:
            conn.execute(f"ALTER TABLE Submissions ADD COLUMN {column} {definition}")
    conn.commit()
    return conn


def _require_admin():
    auth_header = request.headers.get("Authorization", "")
    token = auth_header[len("Bearer "):] if auth_header.startswith("Bearer ") else request.args.get("admin_token")
    if not is_valid_token(token):
        return jsonify({"error": "Admin authentication required"}), 401
    return None


def _fraction(seconds):
    """Formats an exposure time like 0.00025 as "1/4000 s"."""
    if seconds >= 1:
        return f"{seconds:g} s"
    return f"1/{round(1 / seconds)} s"


def _gps_degrees(dms, ref):
    """Converts EXIF (degrees, minutes, seconds) plus an N/S/E/W ref to a
    signed decimal degree."""
    degrees = dms[0] + dms[1] / 60 + dms[2] / 3600
    return -degrees if ref in ("S", "W") else degrees


def _photo_exif(filename):
    """Reads a submitted photo's EXIF and returns the readable fields worth
    showing, as a list of [label, value] pairs (empty if there's no EXIF).
    Read from the file each time rather than stored, so it also covers photos
    submitted before this existed. The camera's serial number is left out.
    Never raises: one photo with odd EXIF mustn't break a whole lookup."""
    try:
        return _read_photo_exif(filename)
    except Exception:
        return []


def _read_photo_exif(filename):
    try:
        with open(os.path.join(PHOTOS_FOLDER, filename), "rb") as f, warnings.catch_warnings():
            # The exif library warns about harmless padding quirks in tags.
            warnings.simplefilter("ignore")
            img = ExifImage(f)
            if not img.has_exif:
                return []
            tags = {}
            for tag in (
                "make", "model", "lens_make", "lens_model", "lens_specification",
                "datetime_original", "datetime", "exposure_time", "f_number",
                "photographic_sensitivity", "focal_length", "focal_length_in_35mm_film",
                "exposure_bias_value", "flash", "pixel_x_dimension", "pixel_y_dimension",
                "image_width", "image_height", "software", "gps_latitude",
                "gps_latitude_ref", "gps_longitude", "gps_longitude_ref", "gps_altitude",
            ):
                try:
                    value = getattr(img, tag)
                except Exception:
                    continue
                if isinstance(value, str):
                    value = value.strip(" \x00")
                    if not value:
                        continue
                # Not "value in (...)": some EXIF objects (e.g. Flash) raise
                # when compared to a string.
                if value is not None:
                    tags[tag] = value
    except Exception:
        return []

    fields = []

    def add(label, value):
        if value not in ("", None):
            fields.append([label, str(value)])

    # Camera: skip the make when the model already names it ("NIKON Z 6",
    # not "NIKON CORPORATION NIKON Z 6").
    make, model = tags.get("make", ""), tags.get("model", "")
    if model and make and model.lower().startswith(make.split()[0].lower()):
        add("Camera", model)
    else:
        add("Camera", " ".join(part for part in (make, model) if part))

    lens = " ".join(part for part in (tags.get("lens_make", ""), tags.get("lens_model", "")) if part)
    if not lens and "lens_specification" in tags:
        low, high, f_low, f_high = (float(v) for v in tags["lens_specification"])
        zoom = f"{low:g} mm" if low == high else f"{low:g}-{high:g} mm"
        aperture = f"f/{f_low:g}" if f_low == f_high else f"f/{f_low:g}-{f_high:g}"
        lens = f"{zoom} {aperture}"
    add("Lens", lens)

    taken = tags.get("datetime_original") or tags.get("datetime")
    if taken:
        try:
            dt = datetime.strptime(taken, "%Y:%m:%d %H:%M:%S")
            # Built by hand: "%-d"/"%-I" (no leading zero) don't exist on Windows.
            taken = f"{dt:%b} {dt.day}, {dt.year}, {dt.hour % 12 or 12}:{dt:%M} {dt:%p}"
        except ValueError:
            pass
    add("Taken", taken)

    if "exposure_time" in tags and tags["exposure_time"] > 0:
        add("Shutter speed", _fraction(float(tags["exposure_time"])))
    if "f_number" in tags:
        add("Aperture", f"f/{float(tags['f_number']):g}")
    add("ISO", tags.get("photographic_sensitivity"))
    if "focal_length" in tags:
        focal = f"{float(tags['focal_length']):g} mm"
        equiv = tags.get("focal_length_in_35mm_film")
        if equiv and float(equiv) != float(tags["focal_length"]):
            focal += f" ({equiv} mm in 35 mm terms)"
        add("Focal length", focal)
    if tags.get("exposure_bias_value"):
        add("Exposure compensation", f"{float(tags['exposure_bias_value']):+g} EV")
    if "flash" in tags:
        add("Flash", "Fired" if getattr(tags["flash"], "flash_fired", False) else "Did not fire")

    width = tags.get("pixel_x_dimension") or tags.get("image_width")
    height = tags.get("pixel_y_dimension") or tags.get("image_height")
    if width and height:
        add("Size", f"{width} x {height} pixels")

    if "gps_latitude" in tags and "gps_longitude" in tags:
        try:
            lat = _gps_degrees(tags["gps_latitude"], tags.get("gps_latitude_ref", "N"))
            lon = _gps_degrees(tags["gps_longitude"], tags.get("gps_longitude_ref", "E"))
            add("GPS", f"{lat:.5f}, {lon:.5f}")
        except Exception:
            pass

    add("Software", tags.get("software"))
    return fields


@submissions_bp.route("/api/submissions/", methods=["POST"])
def create_submission():
    """
    Submits a photo. The contributor must have agreed to the Contributor
    License Agreement; its text is stored with the submission.

    Example request:
    POST /api/submissions/
    Form Data: photo=<file>, name, email, species, location, date_taken, notes,
               agreed=true, agreement_text=<the agreement as shown>

    Example output:
    {
        "id": 12,
        "message": "Thank you! Your photo was submitted."
    }
    """
    form = request.form
    fields = {key: (form.get(key) or "").strip()[:limit] for key, limit in FIELD_LIMITS.items()}

    if form.get("agreed") != "true":
        return jsonify({"error": "You must agree to the Contributor License Agreement"}), 400
    agreement_text = (form.get("agreement_text") or "").strip()[:MAX_AGREEMENT_CHARS]
    if not agreement_text:
        return jsonify({"error": "agreement_text is required"}), 400
    if not fields["name"]:
        return jsonify({"error": "Please enter your name"}), 400
    if "@" not in fields["email"]:
        return jsonify({"error": "Please enter a valid email address"}), 400

    photo = request.files.get("photo")
    if not photo or not photo.filename:
        return jsonify({"error": "Please choose a photo to submit"}), 400
    size = photo.seek(0, os.SEEK_END)
    photo.seek(0, os.SEEK_SET)
    if size > MAX_PHOTO_BYTES:
        return jsonify({"error": "That photo is too large (max 25 MB)"}), 400
    if not photo.mimetype.startswith("image/"):
        return jsonify({"error": "That file isn't an image"}), 400

    conn = _connect()
    filename = save_file(photo, PHOTOS_FOLDER)
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    cursor = conn.execute(
        """
        INSERT INTO Submissions (submitted_at, name, email, species, location, date_taken,
                                 notes, filename, original_filename, agreement_text, agreed_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            now,
            fields["name"],
            fields["email"],
            fields["species"],
            fields["location"],
            fields["date_taken"],
            fields["notes"],
            filename,
            photo.filename[:300],
            agreement_text,
            now,
        ),
    )
    conn.commit()
    new_id = cursor.lastrowid
    conn.close()

    return jsonify({"id": new_id, "message": "Thank you! Your photo was submitted."}), 201


@submissions_bp.route("/api/submissions/", methods=["GET"])
def list_submissions():
    """
    Lists all submissions, newest first, without the stored agreement text,
    each with its photo's readable EXIF fields. Admin only.
    """
    auth_error = _require_admin()
    if auth_error:
        return auth_error

    conn = _connect()
    rows = conn.execute(
        """
        SELECT id, submitted_at, name, email, species, location, date_taken, notes,
               original_filename, agreed_at, filename, added_dataset,
               added_wildlife_id, added_wildlife_name, added_image_id, added_at
        FROM Submissions ORDER BY id DESC
        """
    ).fetchall()
    conn.close()
    result = []
    for row in rows:
        item = dict(row)
        item["exif"] = _photo_exif(item.pop("filename"))
        result.append(item)
    return jsonify(result), 200


@submissions_bp.route("/api/submissions/lookup", methods=["POST"])
def lookup_submissions():
    """
    Returns the submissions made with the given email address (matched
    case-insensitively), newest first, and no others. The email comes in the
    JSON body rather than the URL so it doesn't land in server or proxy logs.

    Example request:
    POST /api/submissions/lookup
    JSON body: {"email": "someone@example.org"}

    Example output:
    [
        {"id": 3, "submitted_at": "...", "name": "...", "species": "...",
         "location": "...", "date_taken": "...", "notes": "...",
         "photo_filename": "3f9c...e6f.jpg",
         "exif": [["Camera", "NIKON Z 6"], ["Shutter speed", "1/4000 s"], ...]}
    ]
    """
    email = ((request.json or {}).get("email") or "").strip().lower()[:FIELD_LIMITS["email"]]
    if "@" not in email:
        return jsonify({"error": "Please enter a valid email address"}), 400

    conn = _connect()
    rows = conn.execute(
        """
        SELECT id, submitted_at, name, species, location, date_taken, notes,
               filename AS photo_filename
        FROM Submissions WHERE lower(trim(email)) = ? ORDER BY id DESC
        """,
        (email,),
    ).fetchall()
    conn.close()
    return jsonify([{**dict(row), "exif": _photo_exif(row["photo_filename"])} for row in rows]), 200


@submissions_bp.route("/api/submissions/photo/<filename>", methods=["GET"])
def get_submission_photo_by_filename(filename):
    """
    Returns a submitted photo by its stored filename. Public: filenames are
    random 32-hex-digit names that only the lookup above (or the admin list)
    reveals, so knowing one means it came from a lookup for its email.
    """
    conn = _connect()
    row = conn.execute("SELECT filename FROM Submissions WHERE filename = ?", (filename,)).fetchone()
    conn.close()
    if row is None:
        return jsonify({"error": "Photo not found"}), 404
    return send_from_directory(PHOTOS_FOLDER, row["filename"])


@submissions_bp.route("/api/submissions/<int:submission_id>/photo", methods=["GET"])
def get_submission_photo(submission_id):
    """
    Returns a submission's photo. Admin only; the token may be sent as an
    admin_token query param so the URL works in an <img> tag.
    """
    auth_error = _require_admin()
    if auth_error:
        return auth_error

    conn = _connect()
    row = conn.execute("SELECT filename FROM Submissions WHERE id = ?", (submission_id,)).fetchone()
    conn.close()
    if row is None:
        return jsonify({"error": "Submission not found"}), 404
    return send_from_directory(PHOTOS_FOLDER, row["filename"])


@submissions_bp.route("/api/submissions/<int:submission_id>/added", methods=["POST"])
def mark_submission_added(submission_id):
    """
    Records that an admin added a submission's photo to a species, so the
    admin list can show where it went. The photo itself is added through the
    usual POST /api/add-image/; this only notes the result. Admin only.

    Example request:
    POST /api/submissions/3/added
    JSON body: {"dataset": "dragonflies", "wildlife_id": 2,
                "wildlife_name": "Calico Pennant", "image_id": 233}
    """
    auth_error = _require_admin()
    if auth_error:
        return auth_error

    body = request.json or {}
    dataset = str(body.get("dataset") or "").strip()[:100]
    wildlife_name = str(body.get("wildlife_name") or "").strip()[:200]
    try:
        wildlife_id = int(body.get("wildlife_id"))
        image_id = int(body["image_id"]) if body.get("image_id") is not None else None
    except (TypeError, ValueError):
        return jsonify({"error": "wildlife_id and image_id must be numbers"}), 400
    if not dataset:
        return jsonify({"error": "dataset is required"}), 400

    conn = _connect()
    cursor = conn.execute(
        """
        UPDATE Submissions SET added_dataset = ?, added_wildlife_id = ?,
               added_wildlife_name = ?, added_image_id = ?, added_at = ?
        WHERE id = ?
        """,
        (
            dataset,
            wildlife_id,
            wildlife_name,
            image_id,
            datetime.now(timezone.utc).isoformat(timespec="seconds"),
            submission_id,
        ),
    )
    conn.commit()
    conn.close()
    if cursor.rowcount == 0:
        return jsonify({"error": "Submission not found"}), 404
    return jsonify({"message": "Submission marked as added"}), 200


@submissions_bp.route("/api/submissions/<int:submission_id>", methods=["DELETE"])
def delete_submission(submission_id):
    """Deletes a submission and its photo file. Admin only."""
    auth_error = _require_admin()
    if auth_error:
        return auth_error

    conn = _connect()
    row = conn.execute("SELECT filename FROM Submissions WHERE id = ?", (submission_id,)).fetchone()
    if row is None:
        conn.close()
        return jsonify({"error": "Submission not found"}), 404
    conn.execute("DELETE FROM Submissions WHERE id = ?", (submission_id,))
    conn.commit()
    conn.close()

    photo_path = os.path.join(PHOTOS_FOLDER, row["filename"])
    if os.path.exists(photo_path):
        os.remove(photo_path)
    return jsonify({"message": "Submission deleted"}), 200
