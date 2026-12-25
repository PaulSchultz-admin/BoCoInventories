/**
 * ImageEditModal is the admin form for adding photos to a species page or
 * editing one that's there. The date and photographer in each chosen photo's
 * EXIF are shown and filled in, so they can be corrected before saving. With several photos chosen, each keeps its own details: click a small
 * preview to switch between them.
 */
import { useState } from "react";
import { Camera } from "lucide-react";
import apiService from "../services/apiService";
import { ExifDetails } from "./ExifDetails";

// The EXIF values that fill in a photo's fields, labelled like those fields.
const exifRows = ({ date_taken, copyright }) =>
  [
    ["Date taken", date_taken],
    ["Photographer", copyright]
  ].filter(([, value]) => value);

const inputClass =
  "w-full px-3 py-2 text-gray-700 border border-pink-200 rounded-lg placeholder:text-gray-300 focus:outline-none focus:border-pink-500";

// Photo details: a pending edit's values first, otherwise the saved image's.
function initialPhoto(image, pending, baseUrl, currentThumbnailId) {
  return {
    file: pending?.file ?? null,
    previewUrl:
      (pending?.file && pending.previewUrl) || (image?.image_path ? `${baseUrl}${image.image_path}` : null),
    exif: pending?.exif ?? null, // null until a file is chosen: "loading", "failed" or its date and photographer as [label, value] rows
    dateTaken: pending?.dateTaken ?? image?.date_taken ?? "",
    locationTaken: pending?.locationTaken ?? image?.location_taken ?? "",
    copyright: pending?.copyright ?? image?.copyright ?? "",
    comment: pending?.comment ?? image?.comment ?? "",
    isThumbnail: pending?.isThumbnail ?? (image?.id != null && image.id == currentThumbnailId)
  };
}

// For a new photo whose EXIF couldn't be read here, a blank date or photographer is sent as
// null so the backend fills it in from the photo; otherwise blank means blank.
function toSave(photo, isExisting) {
  if (isExisting || Array.isArray(photo.exif)) return photo;
  return { ...photo, dateTaken: photo.dateTaken || null, copyright: photo.copyright || null };
}

// image is the photo being edited (null to add new ones); pending is its
// unsaved edit, if any. onSave gets the first photo's details, plus the rest of
// a multiple selection as extraPhotos.
export function ImageEditModal({ image, pending, dataset, baseUrl, onClose, onSave, onDelete, currentThumbnailId }) {
  const isExisting = !!image;
  const [photos, setPhotos] = useState(() => [initialPhoto(image, pending, baseUrl, currentThumbnailId)]);
  const [selected, setSelected] = useState(0);
  const photo = photos[selected];

  const update = changes => setPhotos(prev => prev.map((p, i) => (i === selected ? { ...p, ...changes } : p)));
  const setField = key => e => update({ [key]: e.target.value });

  // Shows a photo's EXIF and fills in its date and photographer, unless
  // something has already been entered. Matched by preview URL, so a slow
  // answer for a photo that's since been swapped out is dropped.
  const loadExif = async ({ file, previewUrl }) => {
    let result = null;
    try {
      result = await apiService.readExif(file, dataset);
    } catch (error) {
      console.error("Couldn't read the photo's EXIF:", error);
    }
    setPhotos(prev =>
      prev.map(p =>
        p.previewUrl !== previewUrl
          ? p
          : {
              ...p,
              exif: result ? exifRows(result) : "failed",
              dateTaken: p.dateTaken || result?.date_taken || "",
              copyright: p.copyright || result?.copyright || ""
            }
      )
    );
  };

  // Editing an existing image only ever replaces it with a single file. Details
  // already typed before choosing files carry over to every photo.
  const handleFileChange = e => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const chosen = files.map((file, i) => ({
      ...(isExisting || !photo.file ? photo : initialPhoto(null)),
      isThumbnail: i === 0 && photo.isThumbnail,
      file,
      previewUrl: URL.createObjectURL(file),
      exif: "loading"
    }));
    setPhotos(chosen);
    setSelected(0);
    chosen.forEach(loadExif);
  };

  // Only one photo can be the thumbnail.
  const toggleThumbnail = () =>
    setPhotos(prev => prev.map((p, i) => ({ ...p, isThumbnail: i === selected && !p.isThumbnail })));

  const copyToAll = () =>
    setPhotos(prev =>
      prev.map(p => ({
        ...p,
        locationTaken: photo.locationTaken,
        copyright: photo.copyright,
        comment: photo.comment
      }))
    );

  const handleSave = () => {
    const [first, ...rest] = photos.map(p => toSave(p, isExisting));
    onSave({ ...first, extraPhotos: rest });
  };

  const loading = photos.some(p => p.exif === "loading");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
      <div className="w-full max-w-sm max-h-full p-6 overflow-y-auto shadow-2xl bg-pink-50 rounded-2xl">
        <h2 className="mb-4 text-xl font-bold text-center text-pink-900">Edit Image Details</h2>

        <label className="block mb-4 cursor-pointer">
          <input
            type="file"
            accept="image/*"
            multiple={!isExisting}
            className="hidden"
            onChange={handleFileChange}
          />
          {photo.previewUrl ? (
            <div className="relative overflow-hidden group rounded-xl">
              <img src={photo.previewUrl} className="object-cover w-full h-48 rounded-xl" />
              <div className="absolute inset-0 flex items-center justify-center transition-opacity opacity-0 bg-black/40 group-hover:opacity-100 rounded-xl">
                <Camera className="w-10 h-10 text-white" />
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center w-full h-48 bg-pink-100 border-4 border-pink-400 border-dashed rounded-xl">
              <span className="text-5xl font-light text-pink-500">+</span>
            </div>
          )}
        </label>

        {photos.length > 1 && (
          <div className="mb-4 -mt-2">
            <div className="flex items-center gap-2 p-1 overflow-x-auto">
              {photos.map((p, i) => (
                <button
                  key={p.previewUrl}
                  type="button"
                  onClick={() => setSelected(i)}
                  aria-label={`Photo ${i + 1}`}
                  aria-pressed={i === selected}
                  className={`flex-shrink-0 rounded-lg ${i === selected ? "ring-2 ring-pink-700" : "opacity-60"}`}
                >
                  <img src={p.previewUrl} className="object-cover rounded-lg w-14 h-14" />
                </button>
              ))}
            </div>
            <p className="text-xs font-bold text-pink-600">
              Photo {selected + 1} of {photos.length}. Click a photo to see and change its details.
            </p>
          </div>
        )}

        {photo.exif && (
          <div className="px-3 py-2 mb-4 bg-white border border-pink-200 rounded-lg">
            <p className="text-sm font-bold text-pink-900">From the photo (EXIF)</p>
            {photo.exif === "loading" ? (
              <p className="text-xs text-gray-500">Reading…</p>
            ) : photo.exif === "failed" ? (
              <p className="text-xs text-red-600">Couldn’t read this photo’s info. You can still save it.</p>
            ) : photo.exif.length === 0 ? (
              <p className="text-xs text-gray-500">This photo has no date or photographer in it.</p>
            ) : (
              <ExifDetails fields={photo.exif} />
            )}
          </div>
        )}

        <label className="block mb-3">
          <span className="block mb-1 font-bold text-pink-900">Date taken</span>
          <input
            type="text"
            placeholder="MM/DD/YYYY"
            value={photo.dateTaken}
            onChange={setField("dateTaken")}
            className={inputClass}
          />
        </label>
        <label className="block mb-4">
          <span className="block mb-1 font-bold text-pink-900">Location taken</span>
          <input
            type="text"
            placeholder="City, State"
            value={photo.locationTaken}
            onChange={setField("locationTaken")}
            className={inputClass}
          />
        </label>
        <label className="block mb-4">
          <span className="block mb-1 font-bold text-pink-900">Photographer</span>
          <input
            type="text"
            placeholder="Name"
            value={photo.copyright}
            onChange={setField("copyright")}
            className={inputClass}
          />
        </label>
        <label className="block mb-4">
          <span className="block mb-1 font-bold text-pink-900">Comment</span>
          <textarea
            placeholder="Optional notes about this photo"
            value={photo.comment}
            onChange={setField("comment")}
            rows={2}
            className={`${inputClass} resize-none`}
          />
        </label>

        {photos.length > 1 && (
          <button
            type="button"
            onClick={copyToAll}
            className="w-full px-3 py-2 mb-4 text-sm text-pink-700 transition-colors border border-pink-400 rounded-lg hover:bg-pink-100"
          >
            Use this location, photographer and comment for all {photos.length} photos
          </button>
        )}

        {/* Thumbnail Checkbox */}
        <label className="flex items-center gap-3 mb-5 cursor-pointer" onClick={toggleThumbnail}>
          <div
            className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors flex-shrink-0 ${
              photo.isThumbnail ? "bg-pink-700 border-pink-700" : "border-pink-300 bg-white"
            }`}
          >
            {photo.isThumbnail && <span className="text-xs font-bold text-white">✓</span>}
          </div>
          <span className="font-bold text-pink-900">Set as thumbnail</span>
        </label>

        <div className="flex items-center justify-between gap-3">
          {/* Delete — only for existing images */}
          {image && (
            <button
              onClick={() => {
                if (window.confirm("Delete this image permanently?")) onDelete();
              }}
              className="px-5 py-2 text-red-600 transition-colors border border-red-300 rounded-full hover:bg-red-50"
            >
              Delete
            </button>
          )}
          <div className="flex gap-3 ml-auto">
            <button
              onClick={onClose}
              className="px-5 py-2 text-pink-700 transition-colors border border-pink-400 rounded-full hover:bg-pink-100"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={loading}
              className="px-5 py-2 text-white transition-colors bg-pink-700 rounded-full hover:bg-pink-800 disabled:opacity-50"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
