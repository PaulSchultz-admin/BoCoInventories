/**
 * AddSubmissionModal is the admin window for adding a submitted photo to the
 * site: pick a dataset and species, check or edit the photographer, date,
 * location and comment (pre-filled from the submission), then Add. The photo
 * is fetched from the submissions store and uploaded through the usual
 * add-image route, the same as adding a photo on a species page, so EXIF
 * metadata and date fallbacks work the same way. The submission is then
 * marked with where it went.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import apiService from "../services/apiService";
import { sites } from "../data/sites";

// Same limit as /api/add-image/ (submissions allow up to 25 MB).
const MAX_ADD_BYTES = 10 * 1024 * 1024;

const inputClass =
  "w-full px-3 py-2 mt-1 font-normal text-gray-700 border border-pink-200 rounded-lg placeholder:text-gray-300 focus:outline-none focus:border-pink-500";
const labelClass = "block text-sm font-bold text-pink-900";

// Submissions store dates from a date picker (YYYY-MM-DD); species photos use MM/DD/YYYY.
const toMmDdYyyy = value => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  return match ? `${match[2]}/${match[3]}/${match[1]}` : value || "";
};

// Picks the dataset whose name best matches the species the contributor typed,
// e.g. "dragonfly" → dragonflies; otherwise none, so the admin chooses.
const guessDataset = species => {
  const text = (species || "").toLowerCase();
  const site = sites.find(s => text && text.includes(s.label.toLowerCase().replace(/s$/, "")));
  return site?.id || "";
};

export function AddSubmissionModal({ submission, onClose, onAdded }) {
  const initialDataset = guessDataset(submission.species);
  const [dataset, setDataset] = useState(initialDataset);
  const [species, setSpecies] = useState([]);
  const [speciesLoading, setSpeciesLoading] = useState(Boolean(initialDataset));
  const [wildlifeId, setWildlifeId] = useState("");
  const [fields, setFields] = useState({
    copyright: submission.name || "",
    dateTaken: toMmDdYyyy(submission.date_taken),
    locationTaken: submission.location || "",
    comment: submission.notes || ""
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Load the chosen dataset's species, alphabetically, and preselect the one
  // whose name matches what the contributor typed, if any.
  useEffect(() => {
    if (!dataset) return;
    let cancelled = false;
    apiService
      .getAllWildlife(dataset)
      .then(data => {
        if (cancelled) return;
        const list = [...(data || [])].sort((a, b) => a.name.localeCompare(b.name));
        setSpecies(list);
        const typed = (submission.species || "").trim().toLowerCase();
        const match = typed && list.find(w => w.name.toLowerCase() === typed || w.scientific_name?.toLowerCase() === typed);
        setWildlifeId(match ? String(match.id) : "");
      })
      .catch(() => !cancelled && setError("Couldn't load the species list."))
      .finally(() => !cancelled && setSpeciesLoading(false));
    return () => {
      cancelled = true;
    };
  }, [dataset, submission.species]);

  useEffect(() => {
    const onKey = e => e.key === "Escape" && !saving && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const handleDatasetChange = e => {
    setDataset(e.target.value);
    setSpecies([]);
    setWildlifeId("");
    setError("");
    setSpeciesLoading(Boolean(e.target.value));
  };

  const setField = key => e => setFields(f => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async e => {
    e.preventDefault();
    if (!dataset || !wildlifeId) {
      setError("Choose a dataset and a species.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await fetch(apiService.submissionPhotoUrl(submission.id));
      if (!response.ok) throw new Error("Couldn't load the submitted photo.");
      const blob = await response.blob();
      if (blob.size > MAX_ADD_BYTES) {
        throw new Error("This photo is over 10 MB, the limit for species photos. Resize it and add it from the species page.");
      }
      const file = new File([blob], submission.original_filename || "submitted-photo.jpg", { type: blob.type });
      const added = await apiService.saveImage(
        wildlifeId,
        file,
        fields.dateTaken.trim() || null, // null: use the photo's EXIF
        fields.locationTaken.trim(),
        fields.copyright.trim() || null,
        fields.comment.trim(),
        dataset
      );
      const wildlifeName = species.find(w => String(w.id) === wildlifeId)?.name || "";
      await apiService.markSubmissionAdded(submission.id, {
        dataset,
        wildlifeId: Number(wildlifeId),
        wildlifeName,
        imageId: added?.image_id ?? null
      });
      onAdded({
        added_dataset: dataset,
        added_wildlife_id: Number(wildlifeId),
        added_wildlife_name: wildlifeName,
        added_image_id: added?.image_id ?? null,
        added_at: new Date().toISOString()
      });
    } catch (err) {
      setError(err.response?.data?.error || err.message || "Adding the photo failed.");
      setSaving(false);
    }
  };

  const photoUrl = apiService.submissionPhotoUrl(submission.id);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
      onMouseDown={e => e.target === e.currentTarget && !saving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-submission-title"
        className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto font-sans"
      >
        <h2 id="add-submission-title" className="mb-1 font-serif text-2xl font-bold text-sand-800">
          Add photo to the database
        </h2>
        <p className="mb-4 text-sm text-sand-500">
          Submitted by {submission.name}
          {submission.species && <> as &ldquo;{submission.species}&rdquo;</>}
        </p>

        <img src={photoUrl} alt="Submitted photo" className="block object-contain w-full mb-4 rounded-lg max-h-56 bg-sand-50" />

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              Dataset *
              <select value={dataset} onChange={handleDatasetChange} className={inputClass}>
                <option value="">Choose a dataset</option>
                {sites.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Species *
              <select
                value={wildlifeId}
                onChange={e => setWildlifeId(e.target.value)}
                disabled={!dataset || speciesLoading}
                className={`${inputClass} disabled:bg-gray-50`}
              >
                <option value="">{!dataset ? "Choose a dataset first" : speciesLoading ? "Loading..." : "Choose a species"}</option>
                {species.map(w => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                    {w.scientific_name && w.scientific_name !== w.name ? ` (${w.scientific_name})` : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className={labelClass}>
            Photographer
            <input value={fields.copyright} onChange={setField("copyright")} placeholder="Defaults to the photo's EXIF data, if any" className={inputClass} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              Date taken
              <input value={fields.dateTaken} onChange={setField("dateTaken")} placeholder="MM/DD/YYYY, or the EXIF date" className={inputClass} />
            </label>
            <label className={labelClass}>
              Location taken
              <input value={fields.locationTaken} onChange={setField("locationTaken")} placeholder="City, State" className={inputClass} />
            </label>
          </div>
          <label className={labelClass}>
            Comment
            <textarea rows={2} value={fields.comment} onChange={setField("comment")} className={`${inputClass} resize-y`} />
          </label>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex justify-end gap-3 mt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-5 py-2 border border-gray-300 rounded-full text-sand-600 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 font-bold text-white bg-pink-700 rounded-full hover:bg-pink-800 disabled:opacity-50"
            >
              {saving ? "Adding..." : "Add photo"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
