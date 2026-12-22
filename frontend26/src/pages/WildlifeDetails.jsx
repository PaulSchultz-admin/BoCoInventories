/**
 * WildlifeDetails displays a single wildlife record, including editable fields and gallery management.
 * Admin users can update fields, reorder metadata, upload images, and manage thumbnails.
 */
import { useState, useEffect, useContext, useRef } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import apiService from "../services/apiService";
import { AdminContext } from "../services/adminContext";
import { X, Camera, Trash, GripVertical, ChevronLeft, ChevronRight } from "lucide-react";
import { findGlossaryEntry, highlightGlossaryTerms } from "../utils/glossaryHighlight";
import { GlossaryTerm } from "../components/GlossaryTerm";
import { FILTERED_ORDER_PREFIX } from "./WildlifeDBs/WildlifeDB";
import { ParkInfo, ParkNotes, ParkExpected } from "../components/ParkDetails";
import { signPhoto } from "../utils/parkLocation";

// ImageEditModal shows the image upload/edit form in a modal.
// It handles previewing a file, editing metadata, and optionally deleting the image.
function ImageEditModal({ image, baseUrl, onClose, onSave, onDelete, currentThumbnailId }) {
  const isExisting = !!image;
  const [preview, setPreview] = useState(image?.image_path ? `${baseUrl}${image.image_path}` : null);
  const [file, setFile] = useState(null);
  // Additional files selected alongside the first, when adding new photos in bulk.
  // They share the date/location/copyright/comment fields below.
  const [extraFiles, setExtraFiles] = useState([]);
  const [extraPreviews, setExtraPreviews] = useState([]);
  const [dateTaken, setDateTaken] = useState(image?.date_taken || "");
  const [locationTaken, setLocationTaken] = useState(image?.location_taken || "");
  const [copyright, setCopyright] = useState(image?.copyright || "");
  const [comment, setComment] = useState(image?.comment || "");
  const [isThumbnail, setIsThumbnail] = useState(image?.id != null ? image.id == currentThumbnailId : false);

  // handleFileChange stores the selected image file(s) and generates local preview URLs.
  // Editing an existing image only ever replaces it with a single file.
  const handleFileChange = e => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;
    const [first, ...rest] = selected;
    setFile(first);
    setPreview(URL.createObjectURL(first));
    setExtraFiles(rest);
    setExtraPreviews(rest.map(f => URL.createObjectURL(f)));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
      <div className="w-full max-w-sm p-6 shadow-2xl bg-pink-50 rounded-2xl">
        <h2 className="mb-4 text-xl font-bold text-center text-pink-900">Edit Image Details</h2>

        <label className="block mb-4 cursor-pointer">
          <input
            type="file"
            accept="image/*"
            multiple={!isExisting}
            className="hidden"
            onChange={handleFileChange}
          />
          {preview ? (
            <div className="relative overflow-hidden group rounded-xl">
              <img src={preview} className="object-cover w-full h-48 rounded-xl" />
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

        {!isExisting && extraFiles.length > 0 && (
          <div className="flex items-center gap-2 mb-4 -mt-2 overflow-x-auto">
            {extraPreviews.map((src, i) => (
              <img key={i} src={src} className="flex-shrink-0 object-cover w-14 h-14 rounded-lg" />
            ))}
            <span className="flex-shrink-0 text-xs font-bold text-pink-600">
              +{extraFiles.length} more selected
            </span>
          </div>
        )}

        <div className="mb-3">
          <label className="block mb-1 font-bold text-pink-900">Date taken</label>
          <input
            type="text"
            placeholder="MM/DD/YYYY — defaults to the photo's EXIF date taken"
            value={dateTaken}
            onChange={e => setDateTaken(e.target.value)}
            className="w-full px-3 py-2 text-gray-700 border border-pink-200 rounded-lg placeholder:text-gray-300 focus:outline-none focus:border-pink-500"
          />
        </div>
        <div className="mb-4">
          <label className="block mb-1 font-bold text-pink-900">Location taken</label>
          <input
            type="text"
            placeholder="City, State"
            value={locationTaken}
            onChange={e => setLocationTaken(e.target.value)}
            className="w-full px-3 py-2 text-gray-700 border border-pink-200 rounded-lg placeholder:text-gray-300 focus:outline-none focus:border-pink-500"
          />
        </div>
        <div className="mb-4">
          <label className="block mb-1 font-bold text-pink-900">Photographer</label>
          <input
            type="text"
            placeholder="Defaults to the photo's EXIF data, if any"
            value={copyright}
            onChange={e => setCopyright(e.target.value)}
            className="w-full px-3 py-2 text-gray-700 border border-pink-200 rounded-lg placeholder:text-gray-300 focus:outline-none focus:border-pink-500"
          />
        </div>
        <div className="mb-4">
          <label className="block mb-1 font-bold text-pink-900">Comment</label>
          <textarea
            placeholder="Optional notes about this photo"
            value={comment}
            onChange={e => setComment(e.target.value)}
            rows={2}
            className="w-full px-3 py-2 text-gray-700 border border-pink-200 rounded-lg resize-none placeholder:text-gray-300 focus:outline-none focus:border-pink-500"
          />
        </div>

        {/* Thumbnail Checkbox */}
        <label className="flex items-center gap-3 mb-5 cursor-pointer" onClick={() => setIsThumbnail(prev => !prev)}>
          <div
            className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors flex-shrink-0 ${
              isThumbnail ? "bg-pink-700 border-pink-700" : "border-pink-300 bg-white"
            }`}
          >
            {isThumbnail && <span className="text-xs font-bold text-white">✓</span>}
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
              onClick={() =>
                onSave({
                  file,
                  extraFiles,
                  extraPreviews,
                  dateTaken,
                  locationTaken,
                  copyright,
                  comment,
                  isThumbnail,
                  previewUrl: preview
                })
              }
              className="px-5 py-2 text-white transition-colors bg-pink-700 rounded-full hover:bg-pink-800"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// FullscreenModal displays a large image preview and optionally renders
// a watermarked version of the selected wildlife photo.
// Navigation between photos is via the left/right arrow buttons, or a
// left/right swipe on touch devices.
function FullscreenModal({ images, startIndex, wildlife, baseUrl, onClose, backLabel }) {
  const [watermarkedSrc, setWatermarkedSrc] = useState(null);
  const [index, setIndex] = useState(startIndex);
  const touchStartRef = useRef(null);
  const didSwipeRef = useRef(false);

  const matchedImage = images[index];
  const rawSrc = matchedImage?.isPending ? matchedImage.previewUrl : matchedImage?.image_path;
  const src = rawSrc?.startsWith("blob:") || rawSrc?.startsWith("http") ? rawSrc : `${baseUrl}${rawSrc}`;

  const goToNext = () => setIndex(prev => (prev + 1) % images.length);
  const goToPrev = () => setIndex(prev => (prev - 1 + images.length) % images.length);

  const SWIPE_THRESHOLD = 50;

  const handleTouchStart = e => {
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
    didSwipeRef.current = false;
  };

  const handleTouchEnd = e => {
    if (!touchStartRef.current || images.length <= 1) {
      touchStartRef.current = null;
      return;
    }
    const t = e.changedTouches[0];
    const deltaX = t.clientX - touchStartRef.current.x;
    const deltaY = t.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(deltaX) > SWIPE_THRESHOLD && Math.abs(deltaX) > Math.abs(deltaY)) {
      didSwipeRef.current = true;
      if (deltaX < 0) goToNext();
      else goToPrev();
    }
  };

  // A swipe shouldn't also close the modal via the backdrop's click handler.
  const handleBackdropClick = () => {
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    onClose();
  };

  // useEffect(() => {
  //   const metadata = {
  //     name: wildlife?.name || "",
  //     scientific_name: wildlife?.scientific_name || "",
  //     dateTaken: matchedImage?.date_taken || "",
  //     locationTaken: matchedImage?.location_taken || ""
  //   };
  //   buildWatermarkedCanvas(src, metadata).then(setWatermarkedSrc);
  // }, [src, matchedImage, wildlife]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-black/95"
      onClick={handleBackdropClick}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <img
        src={src}
        alt={wildlife?.name}
        draggable={false}
        className="object-contain max-w-full max-h-full rounded-xl select-none [-webkit-touch-callout:none]"
        onClick={e => e.stopPropagation()}
        onContextMenu={e => e.preventDefault()}
        onDragStart={e => e.preventDefault()}
      />

      {images.length > 1 && (
        <>
          <button
            onClick={e => {
              e.stopPropagation();
              goToPrev();
            }}
            className="absolute p-2 text-white transition-colors -translate-y-1/2 rounded-full left-2 md:left-6 top-1/2 bg-black/40 hover:bg-black/60"
            aria-label="Previous photo"
          >
            <ChevronLeft size={28} />
          </button>
          <button
            onClick={e => {
              e.stopPropagation();
              goToNext();
            }}
            className="absolute p-2 text-white transition-colors -translate-y-1/2 rounded-full right-2 md:right-6 top-1/2 bg-black/40 hover:bg-black/60"
            aria-label="Next photo"
          >
            <ChevronRight size={28} />
          </button>
        </>
      )}

      <div className="absolute bottom-0 w-full p-4 text-center text-white bg-black/50">
        <p className="font-bold">{wildlife.name}</p>
        {wildlife.scientific_name !== wildlife.name && <p className="italic" translate="no">{wildlife.scientific_name}</p>}
        {matchedImage?.comment && <p className="italic">{matchedImage.comment}</p>}
        {matchedImage?.location_taken && <p>{matchedImage.location_taken}</p>}
        {matchedImage?.date_taken && <p>{matchedImage.date_taken}</p>}
        {(matchedImage?.metadata?.model || matchedImage?.metadata?.make) && (
          <p>{(matchedImage.metadata.model || matchedImage.metadata.make).trim()}</p>
        )}
        {matchedImage?.copyright && <p>{fullCredit(matchedImage.copyright)}</p>}
        {images.length > 1 && <p className="mt-1 text-xs text-white/60">Photo {index + 1} of {images.length}</p>}
      </div>
      {backLabel && (
        <button className="absolute text-sm text-white top-6 left-5 md:text-base hover:underline" onClick={onClose}>
          ← {backLabel}
        </button>
      )}
      <button className="absolute text-3xl text-white top-5 right-5" onClick={onClose}>
        &times;
      </button>
    </div>
  );
}

const escapeHtml = s =>
  String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// A stored photo credit can carry HTML, license text and a source
// ("Joshua Smith (public domain, CC0) via iNaturalist", "Pete Lypkie, CC BY 4.0,
// via Wikimedia Commons") or an organization co-credit ("Celeste Mazzacano/Xerces
// Society"). photographerName keeps just the name(s). A credit that names only an
// organization ("NPS Photo") is kept, so the photo isn't left uncredited.
const ORG_PATTERN = /\b(society|association|NPS|USFWS|BLM|service|department|agency)\b/i;
function photographerName(credit) {
  if (!credit) return "";
  const text = credit
    .replace(/&(lt|gt|amp|quot|#39|nbsp);/g, e => ({ "&lt;": "<", "&gt;": ">", "&amp;": "&", "&quot;": '"', "&#39;": "'", "&nbsp;": " " })[e])
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "") // script/style blocks, content included
    .replace(/<[^>]*>/g, "") // remaining HTML tags
    .replace(/\([^)]*\)/g, "") // parentheticals: "(public domain, CC0)", nicknames
    .replace(/\s+via\s+.*$/i, "") // "via iNaturalist", "via Wikimedia Commons"
    .split(",")[0] // license text follows the first comma
    .replace(/\s+/g, " ")
    .trim();
  const parts = text.split("/").map(p => p.trim()).filter(Boolean);
  const people = parts.filter(p => !ORG_PATTERN.test(p));
  return (people.length ? people : parts).join(" / ");
}

// fullCredit is the credit line in the full-size photo view. A photo from an
// outside source already names it ("Joshua Smith (public domain, CC0) via
// iNaturalist"), so its credit is shown unchanged, license included; any other
// is credited "via BoCoInventories", like the print card.
const OUTSIDE_SOURCE_PATTERN = /\bvia\b|\bpublic domain\b|\bCC\b/i;
function fullCredit(credit) {
  return OUTSIDE_SOURCE_PATTERN.test(credit) ? `Photo: ${credit}` : `${credit} via BoCoInventories`;
}

// Generates a self-contained HTML page for printing/saving as PDF.
function generatePrintHTML(wildlife, filteredData, fieldOrder, imageSrc, photographer) {
  const fields = fieldOrder
    .filter(key => filteredData[key])
    .map(key => {
      const label = key.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase());
      return `<p><strong>${label}:</strong> ${filteredData[key]}</p>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>${wildlife.name || "Wildlife"}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { background: #b0b0b0; display: flex; justify-content: center; padding: 40px; font-family: Georgia, serif; }
  .card { background: white; border: 2px solid #5b9bd5; padding: 16px 18px; width: 560px; }
  .header { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 10px; }
  .name { font-size: 20px; font-weight: bold; }
  .sci { font-size: 18px; font-style: italic; }
  .photo-wrap { position: relative; width: fit-content; max-width: 100%; margin: 0 auto 16px; }
  .photo { max-width: 100%; max-height: 480px; width: auto; height: auto; border: 1px solid #bbb; display: block; }
  /* Photographer credit overlaid on the photo's lower-left corner; color-adjust
     keeps its dark backing when printing, where backgrounds are dropped by default. */
  .credit { position: absolute; left: 6px; bottom: 6px; padding: 2px 6px; font: 11px Arial, sans-serif; color: #fff; background: rgba(0, 0, 0, 0.55); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .fields p { margin-bottom: 13px; font-size: 15px; line-height: 1.55; }
  @media print {
    body { background: white; padding: 0; justify-content: flex-start; }
    .card { border: 2px solid #5b9bd5; width: 100%; }
  }
</style>
</head>
<body>
<div class="card">
  <div class="header">
    <span class="name">${wildlife.name || ""}</span>
    <span class="sci" translate="no">${wildlife.scientific_name || ""}</span>
  </div>
  <div class="photo-wrap">
    <img class="photo" src="${imageSrc}" alt="${wildlife.name}" />
    ${photographer ? `<span class="credit">${escapeHtml(photographer)} via BoCoInventories</span>` : ""}
  </div>
  <div class="fields">${fields}</div>
</div>
</body>
</html>`;
}

// PrintLayoutModal shows a preview of the print card and lets the user open
// a print/save dialog in a new window.
function PrintLayoutModal({ wildlife, filteredData, fieldOrder, highlight, thumbnail, images, baseUrl, onClose }) {
  const rawSrc = highlight || thumbnail;
  const imageSrc = rawSrc?.startsWith("blob:") || rawSrc?.startsWith("http") ? rawSrc : `${baseUrl}${rawSrc}`;
  const photographer = photographerName(
    images.find(img => img.image_path === rawSrc || img.previewUrl === rawSrc)?.copyright
  );

  const handlePrint = () => {
    const html = generatePrintHTML(wildlife, filteredData, fieldOrder, imageSrc, photographer);
    const win = window.open("", "_blank");
    if (!win) {
      alert("Pop-up blocked — please allow pop-ups for this site.");
      return;
    }
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-6 pt-6 overflow-y-auto bg-black/70"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl p-8 shadow-2xl bg-zinc-300 rounded-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Close */}
        <button
          onClick={onClose}
          className="absolute text-2xl leading-none top-3 right-4 text-zinc-500 hover:text-zinc-800"
        >
          &times;
        </button>

        {/* Card preview */}
        <div className="p-4 font-serif bg-white border-2 border-blue-400">
          {/* Header row */}
          <div className="flex items-baseline justify-between mb-3">
            <span className="text-lg font-bold">{wildlife.name}</span>
            <span className="text-base italic" translate="no">{wildlife.scientific_name}</span>
          </div>

          {/* Photo */}
          <div className="relative mx-auto mb-4 w-fit max-w-full">
            <img src={imageSrc} alt={wildlife.name} className="block max-w-full border border-gray-300 max-h-96" />
            {photographer && (
              <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 font-sans text-[11px] text-white bg-black/55">
                {photographer} via BoCoInventories
              </span>
            )}
          </div>

          {/* Fields */}
          <div className="space-y-2 text-sm leading-relaxed">
            {fieldOrder
              .filter(key => filteredData[key])
              .map(key => (
                <p key={key}>
                  <strong className="capitalize">{key.replace(/_/g, " ")}:</strong> {filteredData[key]}
                </p>
              ))}
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex justify-end gap-3 mt-5">
          <button
            onClick={onClose}
            className="px-5 py-2 transition-colors border rounded-full border-zinc-400 text-zinc-700 hover:bg-zinc-200"
          >
            Cancel
          </button>
          <button
            onClick={handlePrint}
            className="px-6 py-2 font-semibold text-white transition-colors bg-blue-600 rounded-full hover:bg-blue-700"
          >
            ⬇ Download / Print
          </button>
        </div>
      </div>
    </div>
  );
}

// WildlifeDetails is the main detail page for a single wildlife entity.
// It supports viewing, editing, image management, and metadata ordering.
export default function WildlifeDetails() {
  const { admin } = useContext(AdminContext);
  const { category, wildlifeId } = useParams();
  // A park's page shows its own details (components/ParkDetails.jsx) instead
  // of the species info card, and has nothing to print, so the info card and
  // Print Layout button are left out.
  const isPark = category === "parks";

  const [wildlife, setWildlife] = useState(null);
  const [filteredData, setFilteredData] = useState({});
  const [categoryId, setCategoryId] = useState(null);
  const [thumbnail, setThumbnail] = useState(null);
  const [highlight, setHighlight] = useState(null);
  const [images, setImages] = useState([]);
  const [imageClicked, setImageClicked] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const isNew = wildlifeId === "new";
  const [editingImage, setEditingImage] = useState(null);
  const [pendingThumbnail, setPendingThumbnail] = useState(null);
  const [pendingImages, setPendingImages] = useState([]);
  const [showPrintLayout, setShowPrintLayout] = useState(false);

  const [fieldOrder, setFieldOrder] = useState([]); // array of field name strings
  const [fieldsNameToId, setFieldsNameToId] = useState({}); // { fieldName: fieldId }
  const [orderDirty, setOrderDirty] = useState(false);
  const [glossaryTerms, setGlossaryTerms] = useState([]);
  const dragItem = useRef(null);
  const dragOverItem = useRef(null);
  const imageDragItem = useRef(null);
  const imageDragOverItem = useRef(null);
  const [draggingImageIndex, setDraggingImageIndex] = useState(null);
  const [dropImageIndex, setDropImageIndex] = useState(null);
  const [imageOrderDirty, setImageOrderDirty] = useState(false);

  const BASE_IMG_URL = `${import.meta.env.VITE_BACKEND_URL}/api/get-image/`;

  // Load category metadata and wildlife record data whenever the route changes.
  // When creating a new wildlife item, initialize blank fields. Otherwise load
  // the existing entry and its images.
  useEffect(() => {
    const fetchData = async () => {
      try {
        const fieldsResponse = await apiService.getCategoriesAndFields(category);
        const categoryEntry = Object.values(fieldsResponse.categories).find(
          c => c.name.toLowerCase() === category.toLowerCase()
        );

        // A park's fields still load (creating an entry needs every field sent,
        // even blank), though its info card is hidden: they're edited on the
        // Parks page instead.
        const fieldNames = (categoryEntry?.field_ids || []).map(id => fieldsResponse.fields[id]).filter(Boolean);

        if (isNew) {
          setCategoryId(categoryEntry?.id);
          const blankData = {};
          fieldNames.forEach(field => {
            blankData[field.name] = "";
          });
          setWildlife({ name: "", scientific_name: "" });
          setFilteredData(blankData);
          const nameToId = {};
          fieldNames.forEach(f => {
            nameToId[f.name] = f.id;
          });
          setFieldsNameToId(nameToId);
          setFieldOrder(fieldNames.map(f => f.name));
          setImages([]);
        } else {
          const data = await apiService.getWildlifeById(wildlifeId, category);
          const wildlifeImages = await apiService.getImagesByWildlifeId(data.id, category);

          setWildlife(data);
          setCategoryId(data.category_id);
          setImages(wildlifeImages);

          const thumbnailImg = wildlifeImages.find(img => img.id == data.thumbnail_id) || wildlifeImages[0];
          if (thumbnailImg) {
            setThumbnail(thumbnailImg.image_path);
            setHighlight(thumbnailImg.image_path);
          }

          const {
            id: _id,
            scientific_name: _scientific_name,
            name: _name,
            category_id: _category_id,
            thumbnail_id: _thumbnail_id,
            ...rest
          } = data;
          const allFieldData = {};
          fieldNames.forEach(field => {
            allFieldData[field.name] = rest[field.name] ?? "";
          });
          setFilteredData(allFieldData);
          const nameToId = {};
          fieldNames.forEach(f => {
            nameToId[f.name] = f.id;
          });
          setFieldsNameToId(nameToId);
          const orderedNames = fieldNames.map(f => f.name).filter(Boolean);
          setFieldOrder(orderedNames);
        }
      } catch (error) {
        console.error("Error fetching details:", error);
      }
    };
    fetchData();
  }, [wildlifeId, category, isNew]);

  // Load the category's glossary so field labels and descriptions can be annotated with tooltips.
  useEffect(() => {
    apiService
      .getGlossaryTerms(category)
      .then(data => setGlossaryTerms(data || []))
      .catch(error => console.error("Error fetching glossary terms:", error));
  }, [category]);

  // Species-to-species navigation: step through whichever filtered/sorted list
  // the user was browsing on the database grid (persisted by WildlifeDB),
  // falling back to the full alphabetical species list if opened directly.
  const [orderedSpeciesIds, setOrderedSpeciesIds] = useState([]);
  const speciesTouchStartRef = useRef(null);
  const didSwipeSpeciesRef = useRef(false);

  useEffect(() => {
    if (isNew) return;
    const stored = sessionStorage.getItem(FILTERED_ORDER_PREFIX + category);
    if (stored) {
      try {
        const ids = JSON.parse(stored);
        if (Array.isArray(ids) && ids.includes(Number(wildlifeId))) {
          setOrderedSpeciesIds(ids);
          return;
        }
      } catch {
        // fall through to the full-list fallback below
      }
    }
    apiService
      .getAllWildlife(category)
      .then(data => {
        const all = Object.values(data || {});
        const sorted = [...all].sort((a, b) => (a.name || "").localeCompare(b.name || ""));
        setOrderedSpeciesIds(sorted.map(w => w.id));
      })
      .catch(() => setOrderedSpeciesIds([]));
  }, [category, wildlifeId, isNew]);

  const handleInputChange = (key, value) => {
    setFilteredData(prev => ({ ...prev, [key]: value }));
  };

  // handleSave persists either a new or existing wildlife entry,
  // then uploads any pending image changes and applies thumbnail selection.
  const handleSave = async () => {
    setIsSaving(true);
    try {
      let savedWildlifeId = isNew ? null : parseInt(wildlifeId);

      const payload = {
        ...filteredData,
        name: wildlife.name,
        // The backend requires a unique second name; a park reuses its own.
        scientific_name: isPark ? wildlife.name : wildlife.scientific_name
        // remove category_id from here entirely — pass it separately below
      };

      if (isNew) {
        const result = await apiService.createWildlife(categoryId, payload, null, category);
        savedWildlifeId = result.wildlife_id;
      } else {
        await apiService.updateWildlife(wildlifeId, categoryId, payload, category);
      }

      // Maps a pending image's temp id to the id the server assigned it, so the
      // saved photo order can refer to photos that were only just uploaded.
      const savedImageIds = {};

      for (const pending of pendingImages) {
        const isReplacement = typeof pending.tempId !== "string" || !pending.tempId.startsWith("pending-");

        if (!pending.file && !isReplacement) continue; // brand new image with no file — nothing to save

        let savedImageId;

        if (isReplacement) {
          // Edit of existing image — replace the file and/or copyright/date/location taken/comment in place
          await apiService.replaceImage(
            pending.tempId,
            pending.file || null,
            pending.copyright,
            pending.dateTaken,
            pending.locationTaken,
            pending.comment,
            category
          );
          savedImageId = pending.tempId; // ID stays the same
        } else {
          // Brand new image
          const result = await apiService.saveImage(
            savedWildlifeId,
            pending.file,
            pending.dateTaken,
            pending.locationTaken,
            pending.copyright,
            pending.comment,
            category
          );
          savedImageId = result?.image_id;
        }
        savedImageIds[pending.tempId] = savedImageId;

        if (pending.isThumbnail && savedImageId) {
          await apiService.setThumbnail({
            wildlife_id: savedWildlifeId,
            thumbnail_id: savedImageId,
            dataset: category
          });
          setWildlife(prev => ({ ...prev, thumbnail_id: savedImageId })); // ← keep in sync
          setThumbnail(images.find(img => img.id === savedImageId)?.image_path || thumbnail);
        }
      }

      if (pendingThumbnail && !pendingThumbnail.startsWith("blob:")) {
        const matchedImage = images.find(img => `${BASE_IMG_URL}${img.image_path}` === pendingThumbnail);
        if (matchedImage && !matchedImage.isPending) {
          await apiService.setThumbnail({
            wildlife_id: savedWildlifeId,
            thumbnail_id: matchedImage.id,
            dataset: category
          });
          setWildlife(prev => ({ ...prev, thumbnail_id: matchedImage.id }));
        }
      }

      setPendingThumbnail(null);
      if (orderDirty) {
        const orderedFieldIds = fieldOrder.map(name => fieldsNameToId[name]).filter(Boolean);
        await apiService.reorderFields(categoryId, orderedFieldIds, category);
        setOrderDirty(false);
      }
      if (imageOrderDirty) {
        const orderedImageIds = images
          .map(img => savedImageIds[img.id] ?? (typeof img.id === "number" ? img.id : null))
          .filter(id => id != null);
        await apiService.reorderImages(savedWildlifeId, orderedImageIds, category);
        setImageOrderDirty(false);
        // Reload so every photo carries its real server id for later reorders.
        setImages(await apiService.getImagesByWildlifeId(savedWildlifeId, category));
      }
      setPendingImages([]);
      alert("Changes saved!");
    } catch (error) {
      console.error("Full error:", error); // the error object itself
      console.error("Message:", error.message); // always exists
      console.error("Stack:", error.stack); // tells you where it threw
      const backendMessage =
        error.response?.data?.message || error.response?.data?.error || error.message;
      alert("Save failed: " + backendMessage);
    } finally {
      setIsSaving(false);
    }
  };

  const navigate = useNavigate();

  const handleDelete = async () => {
    const confirmed = window.confirm(`Are you sure you want to delete "${wildlife.name}"? This cannot be undone.`);
    if (!confirmed) return;

    try {
      await apiService.deleteWildlife(wildlifeId, category);
      alert("Successfully deleted.");
      if (isPark) navigate("/parks");
      else navigate(-1); // or navigate("/admin") — wherever your list lives
    } catch (error) {
      console.error("Delete failed:", error);
      const backendMessage =
        error.response?.data?.message || error.response?.data?.error || error.message;
      alert("Delete failed: " + backendMessage);
    }
  };

  if (!wildlife) return <div className="p-10 text-center">Loading...</div>;

  // Arrow buttons and swipe gestures step to the adjacent species in
  // orderedSpeciesIds, wrapping around at either end.
  const currentSpeciesIndex = orderedSpeciesIds.indexOf(Number(wildlifeId));
  // Parks don't step to each other: a park's page is reached from its card on
  // the Parks page, so its main photo has no arrows or park-to-park swipe.
  const hasSpeciesSiblings = !isPark && orderedSpeciesIds.length > 1 && currentSpeciesIndex !== -1;
  const prevSpeciesId = hasSpeciesSiblings
    ? orderedSpeciesIds[(currentSpeciesIndex - 1 + orderedSpeciesIds.length) % orderedSpeciesIds.length]
    : null;
  const nextSpeciesId = hasSpeciesSiblings
    ? orderedSpeciesIds[(currentSpeciesIndex + 1) % orderedSpeciesIds.length]
    : null;

  const goToPrevSpecies = () => prevSpeciesId != null && navigate(`/${category}/${prevSpeciesId}`);
  const goToNextSpecies = () => nextSpeciesId != null && navigate(`/${category}/${nextSpeciesId}`);

  const handleSpeciesTouchStart = e => {
    const t = e.touches[0];
    speciesTouchStartRef.current = { x: t.clientX, y: t.clientY };
    didSwipeSpeciesRef.current = false;
  };

  const handleSpeciesTouchEnd = e => {
    if (!speciesTouchStartRef.current || !hasSpeciesSiblings) {
      speciesTouchStartRef.current = null;
      return;
    }
    const t = e.changedTouches[0];
    const deltaX = t.clientX - speciesTouchStartRef.current.x;
    const deltaY = t.clientY - speciesTouchStartRef.current.y;
    speciesTouchStartRef.current = null;

    if (Math.abs(deltaX) > 50 && Math.abs(deltaX) > Math.abs(deltaY)) {
      didSwipeSpeciesRef.current = true;
      if (deltaX < 0) goToNextSpecies();
      else goToPrevSpecies();
    }
  };

  // A swipe shouldn't also trigger the image's own click behavior (opening the
  // fullscreen view, or the admin edit overlay).
  const consumeSwipeGuard = () => {
    if (!didSwipeSpeciesRef.current) return false;
    didSwipeSpeciesRef.current = false;
    return true;
  };

  const handleDragStart = index => {
    dragItem.current = index;
  };
  const handleDragEnter = index => {
    dragOverItem.current = index;
  };
  const handleDragEnd = () => {
    if (dragItem.current === null || dragOverItem.current === null) return;
    const newOrder = [...fieldOrder];
    const [dragged] = newOrder.splice(dragItem.current, 1);
    newOrder.splice(dragOverItem.current, 0, dragged);
    setFieldOrder(newOrder);
    setOrderDirty(true);
    dragItem.current = null;
    dragOverItem.current = null;
  };

  const handleImageDragStart = index => {
    imageDragItem.current = index;
    setDraggingImageIndex(index);
  };
  const handleImageDragEnter = index => {
    imageDragOverItem.current = index;
    setDropImageIndex(index);
  };
  const handleImageDragEnd = () => {
    const from = imageDragItem.current;
    const to = imageDragOverItem.current;
    imageDragItem.current = null;
    imageDragOverItem.current = null;
    setDraggingImageIndex(null);
    setDropImageIndex(null);
    if (from === null || to === null || from === to) return;
    setImages(prev => {
      const next = [...prev];
      const [dragged] = next.splice(from, 1);
      next.splice(to, 0, dragged);
      return next;
    });
    setImageOrderDirty(true);
  };

  return (
    <div className="min-h-screen pb-20 bg-sand-50/30">
      {/* 1. Header Section */}
      <div className="relative h-64 overflow-hidden md:h-80">
        <img
          src={pendingThumbnail || `${BASE_IMG_URL}${thumbnail}`}
          className="absolute inset-0 object-cover w-full h-full scale-110 blur-md"
          alt="background"
          onContextMenu={e => e.preventDefault()}
          onDragStart={e => e.preventDefault()}
        />
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/30 text-sand-50">
          <Link to={`/${category}`} className="absolute text-sm top-4 left-4 md:text-base hover:underline">
            ← Back to {isPark ? "Parks" : "Database"}
          </Link>
          {admin ? (
            <div className="flex flex-col items-center gap-2 w-max">
              <input
                type="text"
                placeholder={isPark ? "Park Name" : "Common Name"}
                className="text-4xl md:text-5xl font-serif font-bold text-center bg-transparent border-b-2 border-pink-400 outline-none w-full placeholder:text-sand-200/50"
                value={wildlife?.name || ""}
                onChange={e => setWildlife({ ...wildlife, name: e.target.value })}
              />
              {!isPark && (
                <input
                  type="text"
                  placeholder="Scientific Name"
                  className="text-xl md:text-2xl font-serif italic mt-2 opacity-90 bg-transparent border-b border-pink-300 outline-none text-center w-full placeholder:text-sand-200/50"
                  value={wildlife?.scientific_name || ""}
                  onChange={e => setWildlife({ ...wildlife, scientific_name: e.target.value })}
                />
              )}
            </div>
          ) : (
            <>
              <h1 className="text-4xl md:text-5xl font-serif font-bold text-center">{wildlife.name}</h1>
              {/* The backend requires a unique second name, so a park repeats its own. */}
              {wildlife.scientific_name !== wildlife.name && (
                <p translate="no" className="text-xl md:text-2xl font-serif italic mt-2 opacity-90">{wildlife.scientific_name}</p>
              )}
            </>
          )}
        </div>
      </div>

      {/* 2. Main Content Container */}
      <div className="relative z-10 max-w-6xl px-4 mx-auto -mt-10">
        <div className="flex flex-col gap-8 p-6 overflow-hidden shadow-2xl bg-sand-50 rounded-xl lg:flex-row">
          {/* Left Column: Info Card (Original Layout + Admin Inputs) */}
          <div className={`order-2 p-8 border lg:order-1 lg:w-5/12 bg-sand-100/70 rounded-2xl border-sand-200/50 ${isPark ? "hidden" : ""}`}>
            {fieldOrder.map((key, index) => {
              const label = key.replace("_", " ");
              const labelGlossaryEntry = findGlossaryEntry(label, glossaryTerms);
              return (
              <div
                key={key}
                className={`mb-6 ${admin ? "cursor-grab active:cursor-grabbing" : ""}`}
                draggable={admin}
                onDragStart={() => handleDragStart(index)}
                onDragEnter={() => handleDragEnter(index)}
                onDragEnd={handleDragEnd}
                onDragOver={e => e.preventDefault()}
              >
                <div className="flex items-center gap-2">
                  {admin && <GripVertical className="flex-shrink-0 w-4 h-4 -ml-1 text-pink-300 hover:text-pink-500" />}
                  <h3 className="mb-1 text-xl font-bold capitalize text-sand-600">
                    {labelGlossaryEntry ? (
                      <GlossaryTerm definition={labelGlossaryEntry.description}>{label}</GlossaryTerm>
                    ) : (
                      label
                    )}
                  </h3>
                </div>

                {admin ? (
                  <textarea
                    value={filteredData[key] || ""}
                    onChange={e => handleInputChange(key, e.target.value)}
                    className="w-full p-3 font-sans text-gray-800 transition-colors bg-white border-2 border-pink-200 resize-none rounded-xl focus:outline-none focus:border-pink-500"
                    rows={2}
                  />
                ) : (
                  <p className="leading-relaxed text-gray-700">
                    {filteredData[key] ? highlightGlossaryTerms(filteredData[key], glossaryTerms) : "No information available."}
                  </p>
                )}
              </div>
              );
            })}
          </div>

          {/* Right Column */}
          <div className={`order-1 flex flex-col lg:order-2 ${isPark ? "w-full" : "lg:w-7/12"}`}>
            {isPark && (
              <ParkInfo
                fields={filteredData}
                sign={signPhoto(images, wildlife?.thumbnail_id)}
                admin={admin}
                onChange={handleInputChange}
              />
            )}
            <div
              className="relative group cursor-zoom-in bg-sand-100 rounded-2xl"
              onTouchStart={handleSpeciesTouchStart}
              onTouchEnd={handleSpeciesTouchEnd}
            >
              <img
                src={
                  highlight?.startsWith("blob:") || highlight?.startsWith("http")
                    ? highlight
                    : `${BASE_IMG_URL}${highlight}`
                }
                alt={wildlife.name}
                className="w-full h-[400px] object-contain rounded-2xl shadow-md transition-transform"
                onClick={() => !admin && !consumeSwipeGuard() && setImageClicked(highlight)}
                onContextMenu={e => e.preventDefault()}
                onDragStart={e => e.preventDefault()}
              />
              {admin && (
                <div
                  className="absolute inset-0 flex items-center justify-center transition-opacity opacity-0 cursor-pointer bg-black/40 group-hover:opacity-100 rounded-2xl"
                  onClick={() =>
                    !consumeSwipeGuard() &&
                    setEditingImage(
                      images.find(img => img.image_path === highlight || img.previewUrl === highlight) || "new"
                    )
                  }
                >
                  <Camera className="w-12 h-12 text-white" />
                </div>
              )}
              {hasSpeciesSiblings && (
                <>
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      goToPrevSpecies();
                    }}
                    className="absolute z-10 p-2 text-white transition-colors -translate-y-1/2 rounded-full left-2 top-1/2 bg-black/40 hover:bg-black/60"
                    aria-label="Previous species"
                  >
                    <ChevronLeft size={24} />
                  </button>
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      goToNextSpecies();
                    }}
                    className="absolute z-10 p-2 text-white transition-colors -translate-y-1/2 rounded-full right-2 top-1/2 bg-black/40 hover:bg-black/60"
                    aria-label="Next species"
                  >
                    <ChevronRight size={24} />
                  </button>
                </>
              )}
            </div>

            {/* Thumbnail Carousel */}
            <div className="p-2 mt-6">
              <div className="grid grid-cols-5 justify-items-center gap-3">
                {images.map((img, index) => {
                  const src = img.isPending ? img.previewUrl : `${BASE_IMG_URL}${img.image_path}`;
                  const isDropTarget =
                    admin && draggingImageIndex !== null && dropImageIndex === index && draggingImageIndex !== index;
                  return (
                    <div
                      key={img.id}
                      className={`relative rounded-lg ${admin ? "cursor-grab active:cursor-grabbing" : ""} ${
                        draggingImageIndex === index ? "opacity-40" : ""
                      } ${isDropTarget ? "outline outline-2 outline-offset-2 outline-pink-400" : ""}`}
                      draggable={admin}
                      onDragStart={() => handleImageDragStart(index)}
                      onDragEnter={() => handleImageDragEnter(index)}
                      onDragEnd={handleImageDragEnd}
                      onDragOver={e => e.preventDefault()}
                    >
                      <img
                        src={src}
                        draggable={false}
                        className={`w-24 h-20 object-cover rounded-lg cursor-pointer transition-all ${
                          (img.isPending ? img.previewUrl : img.image_path) === highlight
                            ? "ring-4 ring-sand-500 scale-105"
                            : "opacity-70 hover:opacity-100"
                        }`}
                        onClick={() => setHighlight(img.isPending ? img.previewUrl : img.image_path)}
                        onContextMenu={e => e.preventDefault()}
                      />
                    </div>
                  );
                })}
                {admin && (
                  <button
                    onClick={() => setEditingImage("new")}
                    className="flex items-center justify-center w-24 h-20 text-2xl font-bold text-pink-500 transition-colors border-2 border-pink-300 border-dashed rounded-lg hover:bg-pink-50"
                  >
                    +
                  </button>
                )}
              </div>
              {admin && images.length > 1 && (
                <p className="mt-3 text-xs text-center text-pink-400">
                  {imageOrderDirty
                    ? "Photo order changed — click Save Changes to keep it."
                    : "Drag a photo to change the order."}
                </p>
              )}
            </div>
            {isPark && (
              <>
                <ParkNotes fields={filteredData} admin={admin} onChange={handleInputChange} />
                <ParkExpected lifeZone={filteredData["Life zone"]} />
              </>
            )}
          </div>
        </div>

        {/* Action Bar — Print Layout is available to everyone; Destroy/Save are admin-only */}
        <div className={`fixed z-50 flex items-center gap-6 px-8 py-4 -translate-x-1/2 bg-white border border-pink-100 rounded-full shadow-2xl bottom-8 left-1/2 ${isPark && !admin ? "hidden" : ""}`}>
          {admin && !isNew && (
            <button
              onClick={handleDelete}
              className="flex gap-2 px-6 py-2 font-bold text-red-600 transition-all border border-red-300 rounded-full hover:bg-red-50"
            >
              <Trash /> Destroy
            </button>
          )}

          {!isPark && (
            <button
              onClick={() => setShowPrintLayout(true)}
              className="px-6 py-2 font-bold text-blue-600 transition-all border border-blue-300 rounded-full hover:bg-blue-50"
            >
              Print Layout
            </button>
          )}

          {admin && (
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="px-6 py-2 font-bold text-white transition-all bg-pink-700 rounded-full hover:bg-pink-800 disabled:opacity-50"
            >
              {isSaving ? "Saving..." : "Save Changes"}
            </button>
          )}
        </div>
        {/* Fullscreen Modal */}
        {imageClicked && (
          <FullscreenModal
            images={images}
            startIndex={Math.max(
              0,
              images.findIndex(img => (img.isPending ? img.previewUrl : img.image_path) === highlight)
            )}
            wildlife={wildlife}
            baseUrl={BASE_IMG_URL}
            onClose={() => setImageClicked(null)}
            backLabel={isPark ? "Back to Photos" : undefined}
          />
        )}
        {showPrintLayout && (
          <PrintLayoutModal
            wildlife={wildlife}
            filteredData={filteredData}
            fieldOrder={fieldOrder}
            highlight={highlight}
            thumbnail={thumbnail}
            images={images}
            baseUrl={BASE_IMG_URL}
            onClose={() => setShowPrintLayout(false)}
          />
        )}
        {editingImage !== null && (
          <ImageEditModal
            image={editingImage === "new" ? null : editingImage}
            baseUrl={BASE_IMG_URL}
            currentThumbnailId={wildlife?.thumbnail_id}
            onClose={() => setEditingImage(null)}
            onDelete={async () => {
              // Don't attempt server delete for unsaved images
              if (String(editingImage.id).startsWith("pending-")) {
                setImages(prev => prev.filter(img => img.id !== editingImage.id));
                setPendingImages(prev => prev.filter(p => p.tempId !== editingImage.id));
                setEditingImage(null);
                return;
              }
              try {
                await apiService.deleteImage(editingImage.id, category);
                setImages(prev => prev.filter(img => img.id !== editingImage.id));
                // If deleted image was highlighted, reset to first remaining
                if (editingImage.image_path === thumbnail) {
                  const remaining = images.filter(img => img.id !== editingImage.id);
                  setThumbnail(remaining[0]?.image_path || null);
                }
                if (highlight === editingImage.image_path) {
                  const remaining = images.filter(img => img.id !== editingImage.id);
                  setHighlight(remaining[0]?.image_path || null);
                }
                setEditingImage(null);
              } catch {
                alert("Failed to delete image.");
              }
            }}
            onSave={data => {
              const isExisting = editingImage !== "new" && editingImage !== null;

              if (data.file) {
                const tempEntry = {
                  id: isExisting ? editingImage.id : `pending-${Date.now()}`,
                  image_path: isExisting ? editingImage.image_path : null,
                  previewUrl: data.previewUrl,
                  isPending: true
                };

                if (isExisting) {
                  // Replace the existing entry in images array
                  setImages(prev => prev.map(img => (img.id === editingImage.id ? tempEntry : img)));
                  // If this was the highlighted image, update highlight
                  if (highlight === editingImage.image_path) {
                    setHighlight(data.previewUrl);
                  }
                } else {
                  // New image — append
                  setImages(prev => [...prev, tempEntry]);
                  setHighlight(data.previewUrl);
                }

                setPendingImages(prev => {
                  // Replace existing pending entry if re-editing, otherwise append
                  const exists = prev.find(p => p.tempId === tempEntry.id);
                  if (exists) {
                    return prev.map(p => (p.tempId === tempEntry.id ? { ...data, tempId: tempEntry.id } : p));
                  }
                  return [...prev, { ...data, tempId: tempEntry.id }];
                });

                // Additional photos selected alongside the first one — each becomes
                // its own pending image, sharing the same metadata entered above.
                if (!isExisting && data.extraFiles?.length > 0) {
                  const extraEntries = data.extraFiles.map((extraFile, i) => {
                    const tempId = `pending-${Date.now()}-${i}`;
                    return {
                      tempEntry: { id: tempId, image_path: null, previewUrl: data.extraPreviews[i], isPending: true },
                      pendingImage: {
                        file: extraFile,
                        dateTaken: data.dateTaken,
                        locationTaken: data.locationTaken,
                        copyright: data.copyright,
                        comment: data.comment,
                        isThumbnail: false,
                        tempId
                      }
                    };
                  });
                  setImages(prev => [...prev, ...extraEntries.map(e => e.tempEntry)]);
                  setPendingImages(prev => [...prev, ...extraEntries.map(e => e.pendingImage)]);
                }
              } else if (
                isExisting &&
                (data.copyright !== (editingImage.copyright || "") ||
                  data.dateTaken !== (editingImage.date_taken || "") ||
                  data.locationTaken !== (editingImage.location_taken || "") ||
                  data.comment !== (editingImage.comment || ""))
              ) {
                // Metadata-only edit — no new file, just persist the copyright/date/location taken/comment change.
                setImages(prev =>
                  prev.map(img =>
                    img.id === editingImage.id
                      ? {
                          ...img,
                          copyright: data.copyright,
                          date_taken: data.dateTaken,
                          location_taken: data.locationTaken,
                          comment: data.comment
                        }
                      : img
                  )
                );
                setPendingImages(prev => {
                  const exists = prev.find(p => p.tempId === editingImage.id);
                  if (exists) {
                    return prev.map(p => (p.tempId === editingImage.id ? { ...data, tempId: editingImage.id } : p));
                  }
                  return [...prev, { ...data, tempId: editingImage.id }];
                });
              }

              // Handle thumbnail update — works for both new file and existing image
              if (data.isThumbnail) {
                const newThumb = data.file ? data.previewUrl : `${BASE_IMG_URL}${editingImage.image_path}`;
                setPendingThumbnail(newThumb);
                setThumbnail(isExisting && !data.file ? editingImage.image_path : thumbnail);
              }

              setEditingImage(null);
            }}
          />
        )}
      </div>
    </div>
  );
}
