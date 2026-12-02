/**
 * SubmissionsReview, shown to admins on the View copyright info page, lists the
 * photos people have submitted through the Contributor License Agreement
 * form: each photo with its contributor's details, a link to the full-size
 * file, an "Add to database" button (see AddSubmissionModal) that's replaced
 * by a note of where the photo went once it's added, and a Delete button.
 */
import { useEffect, useState } from "react";
import apiService from "../services/apiService";
import { Link } from "react-router-dom";
import { ExifDetails } from "./ExifDetails";
import { AddSubmissionModal } from "./AddSubmissionModal";
import { sites } from "../data/sites";

const datasetLabel = id => sites.find(s => s.id === id)?.label || id;

export function SubmissionsReview() {
  const [submissions, setSubmissions] = useState(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(null);

  // After AddSubmissionModal adds a photo, record where it went on that row.
  const handleAdded = addedInfo => {
    setSubmissions(list => list.map(x => (x.id === adding.id ? { ...x, ...addedInfo } : x)));
    setAdding(null);
  };

  useEffect(() => {
    apiService
      .getSubmissions()
      .then(data => setSubmissions(data || []))
      .catch(() => setError("Couldn't load submissions."));
  }, []);

  const handleDelete = async s => {
    if (!window.confirm(`Delete the photo submitted by ${s.name}? This can't be undone.`)) return;
    try {
      await apiService.deleteSubmission(s.id);
      setSubmissions(list => list.filter(x => x.id !== s.id));
    } catch (err) {
      alert("Delete failed: " + (err.response?.data?.error || err.message));
    }
  };

  return (
    <section className="p-6 mt-12 border-2 border-pink-200 border-dashed rounded-2xl">
      <h2 className="mb-1 font-serif text-2xl font-bold text-sand-800">Photo submissions</h2>
      <p className="mb-5 text-sm text-sand-500">Only admins see this list.</p>

      {error && <p className="text-red-600">{error}</p>}
      {submissions?.length === 0 && <p className="text-sand-600">No submissions yet.</p>}

      <ul className="flex flex-col gap-4">
        {submissions?.map(s => {
          const photoUrl = apiService.submissionPhotoUrl(s.id);
          return (
            <li key={s.id} className="flex flex-col gap-4 p-4 bg-white border sm:flex-row rounded-xl border-sand-200">
              <a href={photoUrl} target="_blank" rel="noopener noreferrer" className="shrink-0">
                <img src={photoUrl} alt={s.species || "Submitted photo"} className="block object-contain w-full h-auto rounded-lg max-h-72 sm:w-48 sm:h-36 sm:max-h-none bg-sand-50" />
              </a>
              <div className="flex-1 min-w-0 font-sans text-sm text-sand-700">
                <p className="font-semibold text-base text-sand-800">{s.species || "Species not given"}</p>
                <p>
                  {s.name} · <a href={`mailto:${s.email}`} className="text-pink-700 hover:underline">{s.email}</a>
                </p>
                {(s.location || s.date_taken) && <p>{[s.location, s.date_taken].filter(Boolean).join(" · ")}</p>}
                {s.notes && <p className="mt-1 whitespace-pre-wrap text-sand-600">{s.notes}</p>}
                <p className="mt-1 text-xs text-sand-400">
                  Submitted {new Date(s.submitted_at).toLocaleString()} · agreed to the license · {s.original_filename}
                </p>
                {s.added_dataset && (
                  <p className="mt-1 font-semibold text-green-700">
                    Added to {datasetLabel(s.added_dataset)} ›{" "}
                    <Link to={`/${s.added_dataset}/${s.added_wildlife_id}`} className="underline hover:text-green-900">
                      {s.added_wildlife_name || "species"}
                    </Link>
                    {s.added_at && <span className="font-normal text-green-600"> · {new Date(s.added_at).toLocaleDateString()}</span>}
                  </p>
                )}
                <ExifDetails fields={s.exif} />
              </div>
              <div className="flex gap-2 self-start sm:flex-col">
                {!s.added_dataset && (
                  <button
                    onClick={() => setAdding(s)}
                    className="px-3 py-1.5 text-sm font-semibold text-white bg-pink-700 rounded-full hover:bg-pink-800 whitespace-nowrap"
                  >
                    Add to database
                  </button>
                )}
                <button
                  onClick={() => handleDelete(s)}
                  className="px-3 py-1.5 text-sm font-semibold text-pink-700 border border-pink-300 rounded-full hover:bg-pink-50"
                >
                  Delete
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {adding && <AddSubmissionModal submission={adding} onClose={() => setAdding(null)} onAdded={handleAdded} />}
    </section>
  );
}
