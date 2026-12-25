"""
test_images.py

Unit tests for image management API endpoints.
Tests image upload, retrieval, replacement, and error handling for image operations.

Test Coverage:
    - GET /api/get-image/<filename>: File not found
    - GET /api/get-image-by-image-id/<id>: ID not found
    - POST /api/add-image/: Missing required data and invalid file types
    - PUT /api/replace-image/<id>: Image replacement operations
    - PUT /api/set-thumbnail: Thumbnail assignment
    - DELETE /api/delete_image/: Image deletion with file cleanup
"""

import pytest
import logging
from io import BytesIO

logging.basicConfig(level=logging.DEBUG)
logger = logging.getLogger(__name__)

def test_get_image_by_image_id_not_found(client):
    response = client.get('/api/get-image-by-image-id/999')
    logger.debug(f"Response status: {response.status_code}, JSON: {response.get_json()}")
    assert response.status_code == 404
    assert response.is_json
    assert 'error' in response.get_json()

def test_get_image_nonexistent_filename(client):
    response = client.get('/api/get-image/nonexistentfile.png/')
    logger.debug(f"Response status: {response.status_code}")
    # send_from_directory returns 404 for missing files
    assert response.status_code == 404

def test_add_image_missing_data(client):
    response = client.post('/api/add-image/', data={})
    logger.debug(f"Response status: {response.status_code}, JSON: {response.get_json()}")
    assert response.status_code == 400
    assert response.is_json
    assert 'error' in response.get_json()

def test_add_image_invalid_file_type(client):
    data = {
        'wildlife_id': '1',
        'image_file': (BytesIO(b"not an image"), 'test.txt')
    }
    response = client.post('/api/add-image/', data=data, content_type='multipart/form-data')
    logger.debug(f"Response status: {response.status_code}, JSON: {response.get_json()}")
    assert response.status_code == 400
    assert response.is_json
    assert 'error' in response.get_json()

def test_set_thumbnail_missing_data(client):
    response = client.put('/api/set-thumbnail', data={})
    logger.debug(f"Response status: {response.status_code}, JSON: {response.get_json()}")
    assert response.status_code == 400
    assert response.is_json
    assert 'error' in response.get_json()

def test_set_thumbnail_invalid_ids(client):
    data = {'wildlife_id': '999', 'thumbnail_id': '999'}
    response = client.put('/api/set-thumbnail', data=data)
    logger.debug(f"Response status: {response.status_code}, JSON: {response.get_json()}")
    assert response.status_code in (400, 404)
    assert response.is_json
    assert 'error' in response.get_json()

def test_delete_image_nonexistent_id(client):
    response = client.delete('/api/delete_image/?id=999')
    logger.debug(f"Response status: {response.status_code}, JSON: {response.get_json()}")
    assert response.status_code == 404
    assert response.is_json
    assert 'error' in response.get_json() 

def _jpeg_with_exif(**tags):
    """A tiny JPEG carrying the given EXIF tags (exif library attribute names)."""
    from exif import Image as ExifImage
    from PIL import Image as PILImage

    buffer = BytesIO()
    PILImage.new("RGB", (8, 8)).save(buffer, "JPEG")
    img = ExifImage(buffer.getvalue())
    for tag, value in tags.items():
        setattr(img, tag, value)
    return img.get_file()


def test_read_exif_returns_photographer_and_date(client):
    photo = _jpeg_with_exif(make="Canon", model="Canon EOS 90D", copyright="Pat", datetime_original="2024:06:14 09:05:00")
    response = client.post('/api/read-exif/', data={'image_file': (BytesIO(photo), 'a.jpg')})
    assert response.status_code == 200
    assert response.get_json() == {"copyright": "Pat", "date_taken": "06/14/2024"}


def test_read_exif_handles_unreadable_photo(client):
    response = client.post('/api/read-exif/', data={'image_file': (BytesIO(b"not a jpeg"), 'a.png')})
    assert response.status_code == 200
    assert response.get_json() == {"copyright": "", "date_taken": ""}
    assert client.post('/api/read-exif/', data={}).status_code == 400


@pytest.mark.parametrize("sent, expected", [
    ({}, ("Pat", "06/14/2024")),
    ({"copyright": "", "date_taken": ""}, ("", "")),
    ({"copyright": "Sam", "date_taken": "06/15/2024"}, ("Sam", "06/15/2024")),
])
def test_add_image_exif_only_fills_in_fields_left_out(client, tmp_path, monkeypatch, sent, expected):
    from app import db_helpers
    monkeypatch.setattr(db_helpers, "get_active_image_upload_folder", lambda: str(tmp_path))
    monkeypatch.setattr(db_helpers, "insert", lambda *args: 1)
    photo = _jpeg_with_exif(copyright="Pat", datetime_original="2024:06:14 09:05:00")
    response = client.post('/api/add-image/', data={
        'wildlife_id': '1', 'image_file': (BytesIO(photo), 'a.jpg', 'image/jpeg'), **sent
    })
    assert response.status_code == 201
    body = response.get_json()
    assert (body["copyright"], body["date_taken"]) == expected
