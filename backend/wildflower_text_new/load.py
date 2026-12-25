"""
Adds the new wildflower species drafted in batch_*.json (this folder) to
data/wildflowers/database.db, with their photos from D:\\Flowers.
Written 2026-12-10.

Inputs
  batch_*.json   list of {name, scientific_name, photo_captions, fields{8}}
  "Flowers candidates/candidate photos.csv"  which D:\\Flowers photo shows
                 which species (built from EXIF captions by build_candidates.py)

What it does, through the app's own routes (Flask test client, no server):
  - create-wildlife for each species not already in the database
  - add-image for each of its photos (photos flagged "uncertain caption" are
    skipped). Order: captioned close-ups, then captioned "plant" shots, then
    photos matched only by folder. The first one becomes the thumbnail.
  - copyright by camera: Canon EOS, Panasonic = MarySue Schultz; Canon PowerShot,
    Nikon, Pentax, Sony = Paul Schultz; anything else blank (reported)
  - noxious species are added to the "noxious" display list. New species
    are not put on the Main page, so they show on the "More" page.

Usage (from the backend folder):
  venv/Scripts/python.exe wildflower_text_new/load.py            dry run
  venv/Scripts/python.exe wildflower_text_new/load.py --apply    do it
  add --target DIR to work on a copy of the dataset folder instead (for testing)

--apply first copies database.db and display_list.json to
backups/before-new-wildflowers-<date>/. Species already in the database
(same scientific name) are skipped, so a rerun after a failure is safe.
A plan of every photo is written to "Flowers candidates/load plan.csv".

Afterwards:
  venv/Scripts/python.exe scripts/fill_wildflower_locations.py   (trail names)
  venv/Scripts/python.exe scripts/build_flight_times.py wildflowers   (bloom chart)
"""
import csv, datetime, glob, json, os, shutil, sqlite3, sys

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.dirname(HERE)
DATA = os.path.join(BACKEND, "data", "wildflowers")
PHOTO_ROOT = "D:/Flowers"
CANDIDATES = os.path.join(os.path.dirname(os.path.dirname(BACKEND)), "Flowers candidates")
DATASET = "wildflowers"
CATEGORY_ID = 1

NOXIOUS = {
    "Linaria dalmatica", "Hesperis matronalis", "Carduus nutans", "Centaurea diffusa",
    "Cichorium intybus", "Leucanthemum vulgare", "Anchusa officinalis",
    "Cynoglossum officinale", "Lepidium draba", "Euphorbia myrsinites",
    "Hypericum perforatum", "Verbascum blattaria", "Verbascum thapsus",
}


# Photos placed only by their folder that turned out to be a different plant
# (checked by eye 2026-12-10).
EXCLUDE = {
    "Parry's Primrose and Brook Cress\\DSC_5259.JPG",   # brook cress
    "Parry's Primrose and Brook Cress\\DSC_5260.JPG",   # brook cress
    "Parry's Primrose and Brook Cress\\IMG_7649.jpg",   # brook cress
    "Thistle\\IMG_5364.jpg",                            # wavy-leaved thistle (already on site)
    "Thistle\\DSC_3775.JPG",                            # wavy-leaved thistle
    "Thistle\\DSC_4095.JPG",                            # Canada thistle
    "oddballs\\Tenpetal Blazingstar\\IMGP5454.JPG",     # roadside scene with a person
    "Penstemon\\One Sided\\DSC_3538.JPG",               # loose whorled clusters, not sidebells
    "Penstemon\\One Sided\\DSC_3545.JPG",               # loose whorled clusters, not sidebells
}
REASSIGN = {
    "Thistle\\DSC_4217.JPG": "Carduus nutans",          # musk thistle, not mountain thistle
}


def copyright_for(camera):
    c = camera.upper()
    if "POWERSHOT" in c:
        return "Paul Schultz"
    if "CANON" in c or "EOS" in c or c.startswith("DMC-"):  # DMC- is Panasonic Lumix
        return "MarySue Schultz"
    if c.startswith(("NIKON", "PENTAX", "DSC-", "ILCE-")):  # DSC-/ILCE- are Sony
        return "Paul Schultz"
    return ""


def photo_rank(row):
    cap = row["caption"].lower()
    if not cap:
        group = 2                      # matched only by folder
    elif "plant" in cap:
        group = 1                      # whole-plant shot
    else:
        group = 0
    return (group, row["date"], row["path"])


def load_plan():
    species = []
    for path in sorted(glob.glob(os.path.join(HERE, "batch_*.json"))):
        species += json.load(open(path, encoding="utf-8"))
    photos = {}
    with open(os.path.join(CANDIDATES, "candidate photos.csv"), encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            if row["path"] in EXCLUDE:
                continue
            row["species (iNat)"] = REASSIGN.get(row["path"], row["species (iNat)"])
            if row["species (iNat)"] and not row["uncertain caption"]:
                photos.setdefault(row["species (iNat)"], []).append(row)
    for sp in species:
        sp["photos"] = sorted(photos.get(sp["scientific_name"], []), key=photo_rank)
    return species


def write_plan_csv(species):
    out = os.path.join(CANDIDATES, "load plan.csv")
    with open(out, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["Species", "Scientific name", "Order", "Thumbnail", "Photo", "Caption",
                    "Matched by", "Date", "Camera", "Copyright"])
        for sp in species:
            for i, p in enumerate(sp["photos"], 1):
                w.writerow([sp["name"], sp["scientific_name"], i, "yes" if i == 1 else "",
                            p["path"], p["caption"], p["matched by"], p["date"], p["camera"],
                            copyright_for(p["camera"])])
    return out


def backup():
    dest = os.path.join(os.path.dirname(os.path.dirname(DATA)) if "--target" in sys.argv else BACKEND,
                        "backups", f"before-new-wildflowers-{datetime.date.today()}")
    if os.path.exists(dest):  # never overwrite an earlier backup from the same day
        dest += datetime.datetime.now().strftime("-%H%M%S")
    os.makedirs(dest)
    src = sqlite3.connect(os.path.join(DATA, "database.db"))
    dst = sqlite3.connect(os.path.join(dest, "database.db"))
    src.backup(dst)
    src.close(); dst.close()
    shutil.copy2(os.path.join(DATA, "display_list.json"), dest)
    return dest


def main():
    global DATA
    apply = "--apply" in sys.argv
    if "--target" in sys.argv:
        DATA = os.path.abspath(sys.argv[sys.argv.index("--target") + 1])
    species = load_plan()
    conn = sqlite3.connect(os.path.join(DATA, "database.db"))
    existing = {r[0] for r in conn.execute("SELECT scientific_name FROM Wildlife")}
    conn.close()
    todo = [s for s in species if s["scientific_name"] not in existing]
    n_photos = sum(len(s["photos"]) for s in todo)
    no_photo = [s["name"] for s in todo if not s["photos"]]
    no_credit = sorted({p["camera"] for s in todo for p in s["photos"] if not copyright_for(p["camera"])})
    plan = write_plan_csv(todo)
    print(f"{len(species)} drafted, {len(species) - len(todo)} already in the database, "
          f"{len(todo)} to add with {n_photos} photos")
    print(f"species without photos: {no_photo or 'none'}")
    print(f"cameras with no credit rule (copyright left blank): {no_credit or 'none'}")
    print(f"noxious list additions: {sum(s['scientific_name'] in NOXIOUS for s in todo)}")
    print(f"plan written to {plan}")
    if not apply:
        print("dry run: nothing changed (use --apply)")
        return

    print(f"backup: {backup()}")
    sys.path.insert(0, BACKEND)
    os.chdir(BACKEND)
    from app import admin_sessions, create_app
    from app.routes import display_list as dl
    app = create_app({"DATASET_CONFIGS": {DATASET: {
        "name": DATASET, "db_path": os.path.join(DATA, "database.db"),
        "image_upload_folder": os.path.join(DATA, "uploaded_images")}}, "DEFAULT_DATASET": DATASET})
    client = app.test_client()
    # The routes refuse changes without an admin token (it expires on its own).
    client.environ_base["HTTP_AUTHORIZATION"] = f"Bearer {admin_sessions.create_token()}"
    q = f"?dataset={DATASET}"
    noxious_ids = []
    for sp in todo:
        form = {"name": sp["name"], "scientific_name": sp["scientific_name"],
                "category_id": str(CATEGORY_ID), **sp["fields"]}
        r = client.post(f"/api/create-wildlife/{q}", data=form)
        if r.status_code not in (200, 201):
            sys.exit(f"create-wildlife failed for {sp['name']}: {r.status_code} {r.get_json()}")
        wid = r.get_json()["wildlife_id"]
        thumb = None
        for p in sp["photos"]:
            path = os.path.join(PHOTO_ROOT, p["path"])
            with open(path, "rb") as f:
                r = client.post(f"/api/add-image/{q}", content_type="multipart/form-data", data={
                    "wildlife_id": str(wid), "copyright": copyright_for(p["camera"]),
                    "image_file": (f, os.path.basename(path), "image/jpeg")})
            if r.status_code not in (200, 201):
                sys.exit(f"add-image failed for {sp['name']} {path}: {r.status_code} {r.get_json()}")
            thumb = thumb or r.get_json()["image_id"]
        if thumb:
            r = client.put(f"/api/set-thumbnail{q}", data={"wildlife_id": str(wid), "thumbnail_id": str(thumb)})
            if r.status_code != 200:
                sys.exit(f"set-thumbnail failed for {sp['name']}: {r.get_json()}")
        if sp["scientific_name"] in NOXIOUS:
            noxious_ids.append(wid)
        print(f"  {wid:4} {sp['name']} ({len(sp['photos'])} photos)")

    path = os.path.join(DATA, "display_list.json")
    data = json.load(open(path))
    lists = data.get("lists", {})
    lists["noxious"] = lists.get("noxious", []) + [i for i in noxious_ids if i not in lists.get("noxious", [])]
    dl._write_display_list(data.get("common_ids", []), lists, path)
    print(f"added {len(todo)} species; noxious list now {len(lists['noxious'])}")


if __name__ == "__main__":
    main()
