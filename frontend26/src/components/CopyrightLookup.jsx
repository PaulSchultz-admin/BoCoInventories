/**
 * CopyrightLookup is the public form on View copyright info: a visitor enters
 * an email address and sees the photos submitted with that address (and no
 * others), with the details given for each. The lookup is email-only, by the
 * site owner's choice; see backend routes/submissions.py.
 */
import { useState } from "react";
import apiService from "../services/apiService";
import { ExifDetails } from "./ExifDetails";

export function CopyrightLookup() {
  const [email, setEmail] = useState("");
  const [results, setResults] = useState(null);
  const [searchedEmail, setSearchedEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async e => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await apiService.lookupSubmissions(email.trim());
      setResults(data || []);
      setSearchedEmail(email.trim());
    } catch (err) {
      setResults(null);
      setError(err.response?.data?.error || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="p-6 my-8 bg-white border shadow-sm rounded-2xl border-sand-200 md:p-8">
      <h2 className="mb-1 font-serif text-2xl font-bold text-sand-800">Find your submitted photos</h2>
      <p className="mb-5 font-sans text-sand-600">Enter the email address you used when submitting photos.</p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="copyright-lookup-email" className="sr-only">
          Email address
        </label>
        <input
          id="copyright-lookup-email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.org"
          value={email}
          onChange={e => setEmail(e.target.value)}
          className="flex-1 px-3 py-2 font-sans border border-gray-200 rounded-lg focus:outline-none focus:border-pink-500"
        />
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-2 font-sans font-bold text-white transition-colors bg-pink-700 rounded-full hover:bg-pink-800 disabled:opacity-50"
        >
          {loading ? "Looking..." : "Look up"}
        </button>
      </form>

      {error && <p className="mt-4 font-sans text-sm text-red-600">{error}</p>}

      {results && (
        <div className="mt-6">
          {results.length === 0 ? (
            <p className="font-sans text-sand-600">No photos were found for {searchedEmail}.</p>
          ) : (
            <>
              <p className="mb-4 font-sans text-sm text-sand-500">
                {results.length} photo{results.length === 1 ? "" : "s"} submitted with {searchedEmail}
              </p>
              <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {results.map(s => {
                  const url = apiService.submissionPhotoByFilenameUrl(s.photo_filename);
                  return (
                    <li key={s.id} className="overflow-hidden border rounded-xl border-sand-200 bg-sand-50">
                      <a href={url} target="_blank" rel="noopener noreferrer">
                        <img src={url} alt={s.species || "Submitted photo"} className="block object-contain w-full h-auto max-h-96 bg-sand-100" />
                      </a>
                      <div className="p-3 font-sans text-sm text-sand-700">
                        <p className="text-base font-semibold text-sand-800">{s.species || "Species not given"}</p>
                        <p>Photo: {s.name}</p>
                        {(s.location || s.date_taken) && <p>{[s.location, s.date_taken].filter(Boolean).join(" · ")}</p>}
                        {s.notes && <p className="mt-1 whitespace-pre-wrap text-sand-600">{s.notes}</p>}
                        <p className="mt-1 text-xs text-sand-400">
                          Submitted {new Date(s.submitted_at).toLocaleDateString()} · dedicated to the public domain (CC0)
                        </p>
                        <ExifDetails fields={s.exif} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}
