/**
 * WildlifeDB renders a searchable catalog of wildlife items for a given dataset.
 * It includes a filter sidebar, searchable results, and an admin-only add card.
 * Uses FlexSearch to search across a per-dataset configured set of fields —
 * see SEARCH_CONFIG below — falling back to name, scientific_name, all
 * field_values, and image locations for any dataset without its own entry.
 */
import { useState, useEffect, useContext, useMemo, useRef } from "react";
import { AdminContext } from "../../services/adminContext";
import { NavLink } from "react-router-dom";
import { Filter, X } from "lucide-react";
import FlexSearch from "flexsearch";
import apiService, { withAdminToken } from "../../services/apiService";
import { sortBySize, splitBySize, wingspanText } from "../../data/butterflySizes";
import { navLinks } from "../../components/NavBar";
import { LocationsMap } from "../../components/LocationsMap";
import { OfflineDownload } from "../../components/OfflineDownload";
import { useMediaQuery } from "../../utils/useMediaQuery";
import { sites } from "../../data/sites";

// AddCard renders the admin-only card that links to the new wildlife entry form.
function AddCard({ wildlifeType, label }) {
  return (
    <NavLink
      className="group flex flex-col w-full sm:w-[calc(33.333%-14px)] lg:w-[calc(25%-15px)] rounded-lg overflow-hidden border-2 border-dashed border-pink-200 bg-pink-50/30 hover:bg-pink-50 transition-all duration-200"
      to={`/${wildlifeType}/new`}
    >
      <div className="flex items-center justify-center aspect-square">
        <div className="text-6xl font-light text-pink-300 transition-transform group-hover:scale-110">+</div>
      </div>
      <div className="p-3 bg-white border-t border-pink-100">
        <p className="font-serif text-sm font-semibold text-pink-700">Add {label}</p>
        <p className="font-serif italic text-pink-400 text-xs mt-0.5">New entry</p>
      </div>
    </NavLink>
  );
}

// Result renders a single wildlife card in the database grid.
function Result({ wildlifeType, id, name, sub, image }) {
  return (
    <NavLink
      className="group flex flex-col w-full sm:w-[calc(33.333%-14px)] lg:w-[calc(25%-15px)] rounded-lg overflow-hidden border border-sand-200 bg-white hover:shadow-lg transition-shadow duration-200"
      to={`/${wildlifeType}/${id}`}
    >
      <div className="overflow-hidden aspect-square bg-sand-100">
        {image ? (
          <img
            src={withAdminToken(`${import.meta.env.VITE_BACKEND_URL}/api/get-image-by-image-id/${image}?dataset=${wildlifeType}`)}
            alt={name}
            className="object-contain w-full h-full transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex items-center justify-center w-full h-full text-sand-200">
            <svg viewBox="0 0 64 64" className="w-16 h-16 opacity-30" fill="currentColor">
              <path d="M32 8c-4 0-8 4-8 12 0 4 1.5 7.5 4 10-8-2-16 2-16 10 0 6 5 10 12 10 4 0 7-2 8-4 1 2 4 4 8 4 7 0 12-4 12-10 0-8-8-12-16-10 2.5-2.5 4-6 4-10 0-8-4-12-8-12z" />
            </svg>
          </div>
        )}
      </div>
      <div className="p-3">
        <p className="font-serif text-sm font-semibold leading-tight truncate text-sand-600">{name}</p>
        <p translate="no" className="font-serif italic text-sand-400 text-xs mt-0.5 truncate">{sub}</p>
      </div>
    </NavLink>
  );
}

// FamilyFilter renders a collapsible filter section for one taxonomic family.
function FamilyFilter({
  family,
  genera,
  openFamilies,
  setOpenFamilies,
  familyChecked,
  toggleFamily,
  selectedGenera,
  toggleGenus
}) {
  const isOpen = openFamilies.has(family);

  const toggle = () =>
    setOpenFamilies(prev => {
      const next = new Set(prev);
      next.has(family) ? next.delete(family) : next.add(family);
      return next;
    });

  return (
    <div className="mb-2.5">
      <label
        className="flex items-center gap-2 px-1.5 py-1 rounded cursor-pointer text-sand-600 hover:bg-sand-200 transition-colors select-none"
        onClick={toggle}
      >
        <input
          type="checkbox"
          className="accent-sand-400 w-3.5 h-3.5 shrink-0"
          ref={el => {
            if (el) el.indeterminate = familyChecked === "indeterminate";
          }}
          checked={familyChecked === "checked"}
          onChange={() => toggleFamily(family)}
          onClick={e => e.stopPropagation()}
        />
        <span className="font-serif text-sm">{family}</span>
        <svg
          className={`ml-auto w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${isOpen ? "rotate-90" : ""}`}
          viewBox="0 0 16 16"
          fill="currentColor"
        >
          <path
            d="M6 4l4 4-4 4"
            stroke="currentColor"
            strokeWidth="1.5"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </label>

      {isOpen && (
        <div className="ml-3.5 mt-2 pl-5 border-l border-sand-200 flex flex-col gap-2.5 pb-1">
          {[...genera].map(genus => (
            <label
              key={genus}
              className="flex items-center gap-2 cursor-pointer text-sand-400 italic font-serif text-sm hover:bg-sand-200 rounded px-1 py-0.5 transition-colors select-none"
            >
              <input
                type="checkbox"
                className="accent-sand-400 w-3.5 h-3.5 shrink-0 not-italic"
                checked={selectedGenera.has(genus)}
                onChange={() => toggleGenus(genus)}
              />
              {genus}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

const FLIGHT_ZONES = ["All", "Alpine", "Montane", "Foothills", "Plains"];

function todayIso() {
  const d = new Date();
  const pad = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// FlightTimeFilter renders the "only show species expected on a date" toggle,
// with date/zone inputs that appear once it's checked. Shared between the
// desktop sidebar and the mobile filters modal. Datasets whose flight times
// aren't broken out by life zone (showZone false) get only the date input.
// With sites (a list of place names), the zone input becomes a Location
// input offering All and those places instead.
function FlightTimeFilter({ enabled, setEnabled, date, setDate, zone, setZone, showZone = true, sites = null }) {
  const options = sites ? ["All", ...sites] : FLIGHT_ZONES;
  return (
    <div className="pt-3 mt-3 border-t border-sand-200">
      <label className="flex items-center gap-2 px-1.5 py-1 rounded cursor-pointer text-sand-600 hover:bg-sand-200 transition-colors select-none">
        <input
          type="checkbox"
          className="accent-sand-400 w-3.5 h-3.5 shrink-0"
          checked={enabled}
          onChange={e => setEnabled(e.target.checked)}
        />
        <span className="font-serif text-sm">Expected on a date</span>
      </label>

      {enabled && (
        <div className="ml-3.5 mt-2 pl-5 border-l border-sand-200 flex flex-col gap-2.5 pb-1">
          <label className="flex flex-col gap-1">
            <span className="font-['Montserrat',sans-serif] text-[10px] font-semibold tracking-widest uppercase text-sand-300">
              Date
            </span>
            <input
              type="date"
              value={date}
              onChange={e => setDate(e.target.value)}
              className="font-serif text-sm px-2 py-1 rounded border border-sand-200 bg-white outline-none focus:ring-2 focus:ring-sand-400 focus:ring-opacity-30"
            />
          </label>
          {showZone && (
            <label className="flex flex-col gap-1">
              <span className="font-['Montserrat',sans-serif] text-[10px] font-semibold tracking-widest uppercase text-sand-300">
                {sites ? "Location" : "Life zone"}
              </span>
              <select
                value={zone}
                onChange={e => setZone(e.target.value)}
                className="font-serif text-sm px-2 py-1 rounded border border-sand-200 bg-white outline-none focus:ring-2 focus:ring-sand-400 focus:ring-opacity-30"
              >
                {options.map(z => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </label>
          )}
          {date !== todayIso() && (
            <button
              onClick={() => setDate(todayIso())}
              className="font-serif italic text-sand-400 text-xs text-left hover:text-sand-600 transition-colors"
            >
              Reset to today
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// EditDisplayListModal lets an admin choose which species count as "common"
// (shown on the main grid) versus "less common" (shown on the "More" page).
// A dataset with named "More" lists (moreLists) instead gets one column of
// checkboxes per page, Main first; a species may be on any number of them.
// With listsBySize, the pages are size groups instead: each species is on just
// one (radio buttons), rows run largest first, and a button re-sorts everything
// into equal groups by wingspan.
function EditDisplayListModal({
  allWildlife,
  commonIds,
  mainLabel = "Main",
  moreLists = [],
  lists = {},
  listsBySize = false,
  onSave,
  onClose
}) {
  const columns = [{ key: MAIN_LIST, label: mainLabel }, ...moreLists];
  const multi = moreLists.length > 0;
  const [checked, setChecked] = useState(() => ({
    [MAIN_LIST]: new Set(commonIds),
    ...Object.fromEntries(moreLists.map(l => [l.key, new Set(lists[l.key] ?? [])]))
  }));
  const [saving, setSaving] = useState(false);
  const sorted = listsBySize
    ? sortBySize(allWildlife)
    : [...allWildlife].sort((a, b) => (a.name || "").localeCompare(b.name || ""));

  const toggle = (key, id) =>
    setChecked(prev => {
      const next = new Set(prev[key]);
      next.has(id) ? next.delete(id) : next.add(id);
      return { ...prev, [key]: next };
    });

  const moveTo = (key, id) =>
    setChecked(prev =>
      Object.fromEntries(
        Object.entries(prev).map(([k, ids]) => {
          const next = new Set(ids);
          k === key ? next.add(id) : next.delete(id);
          return [k, next];
        })
      )
    );

  const sortIntoEqualGroups = () => {
    const groups = splitBySize(allWildlife, columns.length);
    setChecked(Object.fromEntries(columns.map((c, i) => [c.key, new Set(groups[i].map(w => w.id))])));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(
        [...checked[MAIN_LIST]],
        multi ? Object.fromEntries(moreLists.map(l => [l.key, [...checked[l.key]]])) : undefined
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" onClick={onClose}>
      <div
        className={`w-full ${multi ? "max-w-2xl" : "max-w-sm"} max-h-[80vh] flex flex-col p-6 shadow-2xl bg-white rounded-2xl`}
        onClick={e => e.stopPropagation()}
      >
        <h2 className="mb-1 text-xl font-serif font-bold text-sand-600">Edit display list</h2>
        <p className="mb-4 text-sm text-sand-400">
          {listsBySize
            ? "Choose the page each species shows on, largest first."
            : multi
            ? "Check a species to show it on that page. A species can be on several pages, or none (it's still findable by search)."
            : 'Checked species show on the main page. Unchecked species show on the "More" page.'}
        </p>
        {listsBySize && (
          <button
            type="button"
            onClick={sortIntoEqualGroups}
            className="self-start px-4 py-1.5 mb-4 text-sm transition-colors border rounded-full border-sand-300 text-sand-600 hover:bg-sand-100"
          >
            Sort into equal groups by size
          </button>
        )}
        <div className="flex-1 overflow-y-auto -mx-1 px-1">
          {multi && (
            <div className="sticky top-0 z-10 flex items-end gap-3 pb-1.5 px-1 bg-white border-b border-sand-200">
              {columns.map(c => (
                <span
                  key={c.key}
                  className="w-14 shrink-0 text-center font-['Montserrat',sans-serif] text-[10px] font-semibold tracking-wider uppercase text-sand-300"
                >
                  {c.label}
                </span>
              ))}
            </div>
          )}
          {sorted.map(w => {
            // With a single column the whole row toggles it; with several,
            // each checkbox cell is its own click target.
            const Row = multi ? "div" : "label";
            const Cell = multi ? "label" : "span";
            return (
              <Row
                key={w.id}
                className={`flex items-center gap-3 py-1.5 px-1 rounded hover:bg-sand-100 ${multi ? "" : "cursor-pointer"}`}
              >
                {columns.map(c => (
                  <Cell key={c.key} className={`flex justify-center shrink-0 ${multi ? "w-14 cursor-pointer" : ""}`}>
                    <input
                      type={listsBySize ? "radio" : "checkbox"}
                      name={listsBySize ? `display-list-${w.id}` : undefined}
                      aria-label={multi ? `${w.name}: ${c.label}` : undefined}
                      className="accent-sand-400 w-4 h-4"
                      checked={checked[c.key].has(w.id)}
                      onChange={() => (listsBySize ? moveTo(c.key, w.id) : toggle(c.key, w.id))}
                    />
                  </Cell>
                ))}
                <span className="min-w-0 truncate">
                  <span className="font-serif text-sand-600">{w.name}</span>{" "}
                  <span translate={listsBySize ? undefined : "no"} className="font-serif italic text-sand-400 text-sm">
                    {listsBySize ? wingspanText(w) : w.scientific_name}
                  </span>
                </span>
              </Row>
            );
          })}
        </div>
        <div className="flex justify-end gap-3 mt-5">
          <button
            onClick={onClose}
            className="px-5 py-2 transition-colors border rounded-full border-sand-300 text-sand-600 hover:bg-sand-100"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2 font-semibold text-white transition-colors rounded-full bg-sand-400 hover:bg-sand-500 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Per-dataset search field configuration: which Wildlife columns, custom
// species-account Fields (by name), and image-metadata columns the search
// bar indexes. Datasets without an entry here fall back to
// DEFAULT_SEARCH_CONFIG (search everything), preserving the original
// behavior until each dataset's fields are deliberately curated.
const DEFAULT_SEARCH_CONFIG = {
  baseFields: ["name", "scientific_name"],
  speciesFields: null, // null = every custom field value, unfiltered
  imageFields: ["locations"]
};

const SEARCH_CONFIG = {
  dragonflies: {
    baseFields: ["name", "scientific_name"],
    speciesFields: ["Habitat", "Appearance", "Behavior"],
    imageFields: ["locations", "copyrights", "comments"]
  },
  butterflies: {
    baseFields: ["name", "scientific_name"],
    speciesFields: ["Appearance", "Habitat", "Host plants"],
    imageFields: ["locations", "copyrights", "comments"]
  },
  wildflowers: {
    baseFields: ["name", "scientific_name"],
    speciesFields: ["General", "Bloom", "Flowers/Fruit", "Leaves", "Habitat", "ID Hints", "Did you know?"],
    imageFields: ["locations", "copyrights", "comments"]
  },
  lichens: {
    baseFields: ["name", "scientific_name"],
    speciesFields: ["Typical Color", "Growth Form", "Visual Highlights", "Habitat", "Other"],
    imageFields: ["locations", "copyrights", "comments"]
  },
  bats: {
    baseFields: ["name", "scientific_name"],
    speciesFields: [
      "Where can it be found in Colorado?",
      "When can it be found in Colorado?",
      "What does it eat?",
      "Where does it roost?"
    ],
    imageFields: ["locations", "copyrights", "comments"]
  },
  raptors: {
    baseFields: ["name", "scientific_name"],
    speciesFields: ["Description", "Voice", "Diet", "Nesting", "Did you know?"],
    imageFields: ["locations", "copyrights", "comments"]
  },
  trees: {
    baseFields: ["name", "scientific_name"],
    speciesFields: ["General", "Bark/Stems", "Leaves", "Flowers/Fruit", "Habitat", "ID Hints"],
    imageFields: ["locations", "copyrights", "comments"]
  },
  mammals: {
    baseFields: ["name", "scientific_name"],
    speciesFields: ["Description", "Habitat", "Behavior", "Signs & Tracks", "Did you know?"],
    imageFields: ["locations", "copyrights", "comments"]
  }
};

function getSearchConfig(type) {
  return { ...DEFAULT_SEARCH_CONFIG, ...SEARCH_CONFIG[type] };
}

// Build a flat searchable string from a wildlife item's field values,
// restricted to speciesFields (by Field name) when given, otherwise all of them.
function buildFieldText(item, speciesFields) {
  if (!item.field_values?.length) return "";
  const values = speciesFields
    ? item.field_values.filter(fv => speciesFields.includes(fv.name))
    : item.field_values;
  return values.map(fv => fv.value).join(" ");
}

// Build a flat searchable string from a wildlife item's aggregated image
// metadata (locations/copyrights/comments), restricted to imageFields.
function buildImageText(item, imageFields) {
  return imageFields.map(key => item[key] ?? "").join(" ");
}

// Filter state (search text, selected genera, expanded families) is persisted
// per dataset in sessionStorage, so it survives navigating to a species detail
// page and back rather than resetting to default.
const FILTER_STORAGE_PREFIX = "wildlifeFilters:";

// The current filtered/sorted result order is also persisted, so the species
// detail page's next/previous navigation can step through the same list the
// user was browsing rather than the full unfiltered dataset.
export const FILTERED_ORDER_PREFIX = "wildlifeFilteredOrder:";

function loadFilterState(type) {
  try {
    const raw = sessionStorage.getItem(FILTER_STORAGE_PREFIX + type);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      search: parsed.search ?? "",
      selectedGenera: new Set(parsed.selectedGenera ?? []),
      openFamilies: new Set(parsed.openFamilies ?? []),
      flightFilterEnabled: parsed.flightFilterEnabled ?? false,
      flightDate: parsed.flightDate ?? todayIso(),
      flightZone: parsed.flightZone ?? "All"
    };
  } catch {
    return null;
  }
}

// Sentinel for a dataset that uses the display-list split but hasn't saved a list yet.
const ALL_COMMON = "all";

// Key for the main grid's column in the display list editor, alongside any
// named "More" lists (moreLists) a dataset keeps.
const MAIN_LIST = "main";

// Default for moreLists. Shared so its identity is stable between renders.
const NO_LISTS = [];

export function WildlifeDB({
  type,
  label,
  heroImage,
  heroPosition = "50% 50%",
  heroQr = null,
  title,
  showLocationsMap = false,
  useDisplayList = false,
  moreView = false,
  moreFamilies = null,
  moreLabel = "More",
  backLabel = "Back",
  mainLabel = "Main",
  moreLists = NO_LISTS,
  moreList = null,
  listsBySize = false,
  extraLinks = [],
  showFlightTimeFilter = false,
  flightTimeZones = true,
  flightSites = null,
  offlineDownload = false
}) {
  const hideBcna = sites.find(s => s.id === type)?.hideBcna ?? false;
  // A family split (moreFamilies) divides the dataset into two separate
  // groups, e.g. dragonflies vs. damselflies, rather than common vs. less
  // common. Each page then keeps its own filters and search stays on it.
  // Named "More" lists that carry their own families (e.g. mammals' Squirrels)
  // are a family split into several pages, linked by the row of page selectors.
  // Their search covers the whole dataset, so a marmot can be found from the
  // main page without knowing it's kept with the squirrels.
  const familyLists = moreLists.some(l => l.families);
  const familySplit = familyLists || (Array.isArray(moreFamilies) && moreFamilies.length > 0);
  const splitPage = familyLists ? moreList : moreView ? "more" : null;
  const filterKey = familySplit && splitPage ? `${type}:${splitPage}` : type;
  const splitSearch = familySplit && !familyLists; // search stays on this page's species
  const savedFilters = loadFilterState(filterKey);
  const [search, setSearch] = useState(savedFilters?.search ?? "");
  const [allWildlife, setAllWildlife] = useState([]);
  const [openFamilies, setOpenFamilies] = useState(savedFilters?.openFamilies ?? new Set());
  const [selectedGenera, setSelectedGenera] = useState(savedFilters?.selectedGenera ?? new Set());
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [commonIds, setCommonIds] = useState(null); // null = not loaded yet, ALL_COMMON = no list configured (only used when useDisplayList)
  const [namedLists, setNamedLists] = useState({}); // moreLists key -> Set of wildlife IDs
  const [showEditDisplayList, setShowEditDisplayList] = useState(false);
  const [flightFilterEnabled, setFlightFilterEnabled] = useState(savedFilters?.flightFilterEnabled ?? false);
  const [flightDate, setFlightDate] = useState(savedFilters?.flightDate ?? todayIso());
  const [flightZone, setFlightZone] = useState(savedFilters?.flightZone ?? "All");
  const [expectedIds, setExpectedIds] = useState(null); // null = filter inactive/not loaded
  // flightSites (a loader resolving to {placeName: {taxa, zone}}) swaps the
  // filter's life zones for All and those places, listed A to Z: a species is
  // expected at a place if it's expected in the place's zone on the date and
  // has been seen there (taxa is a Set of iNaturalist taxon IDs); All is
  // every species expected anywhere, in any zone. The places load once the
  // filter is turned on. flightPlace is the chosen place, or All if the saved
  // choice is a life zone or, once they've loaded, isn't one of the places.
  const [siteData, setSiteData] = useState(null);
  useEffect(() => {
    if (!flightSites || !flightFilterEnabled || siteData) return;
    flightSites()
      .then(setSiteData)
      .catch(() => setSiteData({}));
  }, [flightSites, flightFilterEnabled, siteData]);
  const siteNames = useMemo(
    () => (siteData ? Object.keys(siteData).sort((a, b) => a.localeCompare(b)) : []),
    [siteData]
  );
  const flightPlace = !flightSites
    ? flightZone
    : flightZone === "All" || FLIGHT_ZONES.includes(flightZone) || (siteData && !siteData[flightZone])
      ? "All"
      : flightZone;
  const atSite = flightSites != null && flightPlace !== "All";
  // While the places load, a saved place is listed on its own so it stays shown.
  const siteOptions = siteData || !atSite ? siteNames : [flightPlace];
  const { admin } = useContext(AdminContext);
  // calendarIds is the set of species with a flight calendar, for a site with
  // requireFlightCalendar (see data/sites.js); null until loaded.
  const requireFlightCalendar = sites.find(s => s.id === type)?.requireFlightCalendar ?? false;
  const [calendarIds, setCalendarIds] = useState(null);
  useEffect(() => {
    if (!requireFlightCalendar) return;
    apiService
      .getFlightCalendarIds(type)
      .then(ids => setCalendarIds(new Set(ids ?? [])))
      .catch(() => setCalendarIds(new Set()));
  }, [type, requireFlightCalendar]);
  // Visitors only see species with a card photo (a thumbnail) and, on such a
  // site, a flight calendar, so the grid, search, filters and counts skip the
  // rest. Admins see every species so they can fill them in.
  const wildlife = useMemo(() => {
    if (admin) return allWildlife;
    if (requireFlightCalendar && calendarIds === null) return [];
    return allWildlife.filter(
      w => w.thumbnail_id != null && (!requireFlightCalendar || calendarIds.has(w.id))
    );
  }, [admin, allWildlife, requireFlightCalendar, calendarIds]);
  // Matches Tailwind's md breakpoint, where the desktop sidebar appears.
  const isDesktop = useMediaQuery("(min-width: 48rem)");

  // Load the set of expected wildlife_ids whenever the flight-time filter is
  // enabled and its date/zone change. Species without a matching Wildlife
  // record (no photo yet) can't be shown in this grid anyway, so they're
  // dropped here — see the standalone Flight Calendar page for those.
  useEffect(() => {
    if (!showFlightTimeFilter || !flightFilterEnabled) {
      setExpectedIds(null);
      return;
    }
    if (atSite && !siteData) return; // wait for the places' species
    let cancelled = false;
    apiService
      .getExpectedWildlife(type, flightDate, atSite ? siteData[flightPlace].zone : flightPlace)
      .then(data => {
        if (cancelled) return;
        const seen = atSite ? siteData[flightPlace].taxa : null;
        const ids = new Set(
          (data?.species ?? [])
            .filter(s => !seen || seen.has(s.inat_taxon))
            .map(s => s.wildlife_id)
            .filter(id => id != null)
        );
        setExpectedIds(ids);
      })
      .catch(() => {
        if (!cancelled) setExpectedIds(new Set());
      });
    return () => {
      cancelled = true;
    };
  }, [showFlightTimeFilter, flightFilterEnabled, flightDate, flightPlace, atSite, siteData, type]);

  // Load the "common" species list when this dataset opts into the main/More split.
  useEffect(() => {
    if (!useDisplayList) return;
    apiService
      .getDisplayList(type)
      .then(data => {
        setNamedLists(Object.fromEntries(Object.entries(data?.lists ?? {}).map(([key, ids]) => [key, new Set(ids)])));
        setCommonIds(data?.common_ids == null ? ALL_COMMON : new Set(data.common_ids));
      })
      .catch(() => setCommonIds(new Set()));
  }, [type, useDisplayList]);

  const saveDisplayList = async (newCommonIds, newLists) => {
    await apiService.updateDisplayList(type, newCommonIds, newLists);
    setCommonIds(new Set(newCommonIds));
    if (newLists) {
      setNamedLists(Object.fromEntries(Object.entries(newLists).map(([key, ids]) => [key, new Set(ids)])));
    }
    setShowEditDisplayList(false);
  };

  // A dataset that opts into the split but has no list saved yet treats every
  // species as common, so its main page looks unchanged until an admin edits it.
  const effectiveCommonIds = useMemo(
    () => (commonIds === ALL_COMMON ? new Set(wildlife.map(w => w.id)) : commonIds),
    [commonIds, wildlife]
  );

  // The subset of wildlife this particular view (main grid vs. "More" page,
  // or one named list's page) actually shows. Datasets without a "More" page
  // show everything, as before.
  const visibleWildlife = useMemo(() => {
    if (familySplit) {
      return wildlife.filter(w => {
        const family = (w.field_values || []).find(fv => fv.name.toLowerCase() === "family")?.value ?? "";
        if (familyLists) {
          const list = moreLists.find(l => l.families?.some(f => family.startsWith(f)));
          return (list?.key ?? null) === moreList;
        }
        const inMoreFamilies = moreFamilies.some(f => family.startsWith(f));
        return moreView ? inMoreFamilies : !inMoreFamilies;
      });
    }
    if (!useDisplayList) return wildlife;
    if (effectiveCommonIds === null) return []; // still loading the display list
    if (moreList) {
      const ids = namedLists[moreList] ?? new Set();
      return wildlife.filter(w => ids.has(w.id));
    }
    return wildlife.filter(w => (moreView ? !effectiveCommonIds.has(w.id) : effectiveCommonIds.has(w.id)));
  }, [wildlife, familySplit, familyLists, moreLists, moreFamilies, useDisplayList, moreView, moreList, namedLists, effectiveCommonIds]);

  // Persist filter state whenever it changes so it's there when the user comes back.
  useEffect(() => {
    sessionStorage.setItem(
      FILTER_STORAGE_PREFIX + filterKey,
      JSON.stringify({
        search,
        selectedGenera: [...selectedGenera],
        openFamilies: [...openFamilies],
        flightFilterEnabled,
        flightDate,
        flightZone
      })
    );
  }, [filterKey, search, selectedGenera, openFamilies, flightFilterEnabled, flightDate, flightZone]);

  // FlexSearch document index — rebuilt whenever wildlife data changes.
  // We index three fields: name, scientific_name, and a flattened field_values string.
  const indexRef = useRef(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const data = await apiService.getAllWildlife(type);
        setAllWildlife(Object.values(data));
      } catch (error) {
        console.error("Error fetching wildlife data:", error);
      }
    };
    fetchData();
  }, [type]);

  // Rebuild the FlexSearch index whenever the wildlife array (or dataset) changes.
  useEffect(() => {
    const config = getSearchConfig(type);

    const index = new FlexSearch.Document({
      tokenize: "forward",
      cache: 100,
      document: {
        id: "id",
        index: [
          { field: "name", tokenize: "forward", resolution: 9 },
          { field: "scientific_name", tokenize: "forward", resolution: 7 },
          { field: "field_text", tokenize: "forward", resolution: 5 },
          { field: "image_text", tokenize: "forward", resolution: 5 }
        ]
      }
    });

    // Indexed from the full dataset, not just this view's subset, so search
    // can find a species regardless of whether it's common or less common.
    for (const w of wildlife) {
      index.add({
        id: w.id,
        name: config.baseFields.includes("name") ? (w.name ?? "") : "",
        scientific_name: config.baseFields.includes("scientific_name") ? (w.scientific_name ?? "") : "",
        field_text: buildFieldText(w, config.speciesFields),
        image_text: buildImageText(w, config.imageFields)
      });
    }

    indexRef.current = index;
  }, [wildlife, type]);

  // Build a map of family -> Set of genera from field_values, across the
  // full dataset (see the FlexSearch index above for why) — except with a
  // family split, where each page only offers its own families.
  const familyMap = useMemo(() => {
    const map = new Map();
    for (const w of familySplit ? visibleWildlife : wildlife) {
      const familyField = (w.field_values || []).find(fv => fv.name.toLowerCase() === "family");
      const familyName = familyField ? familyField.value : null;
      if (!familyName) continue;
      if (!map.has(familyName)) map.set(familyName, new Set());
      const genus = w.scientific_name ? w.scientific_name.split(" ")[0] : null;
      if (genus) map.get(familyName).add(genus);
    }
    return new Map([...map.entries()].sort((a, b) => a[0].localeCompare(b[0])));
  }, [wildlife, familySplit, visibleWildlife]);

  // Drop any selected genera that no longer exist in the current data (e.g.
  // stale sessionStorage from before the dataset was populated), so a phantom
  // filter can't silently zero out results with no checkbox left to un-check.
  useEffect(() => {
    const validGenera = new Set([...familyMap.values()].flatMap(genera => [...genera]));
    setSelectedGenera(prev => {
      const next = new Set([...prev].filter(g => validGenera.has(g)));
      return next.size === prev.size ? prev : next;
    });
  }, [familyMap]);

  const toggleFamily = family => {
    const genera = familyMap.get(family) || new Set();
    setSelectedGenera(prev => {
      const next = new Set(prev);
      const allChecked = genera.size > 0 && [...genera].every(g => next.has(g));
      if (allChecked) genera.forEach(g => next.delete(g));
      else genera.forEach(g => next.add(g));
      return next;
    });
  };

  const toggleGenus = genus =>
    setSelectedGenera(prev => {
      const next = new Set(prev);
      next.has(genus) ? next.delete(genus) : next.add(genus);
      return next;
    });

  const familyState = family => {
    const genera = familyMap.get(family) || new Set();
    if (genera.size === 0) return "unchecked";
    let count = 0;
    for (const g of genera) if (selectedGenera.has(g)) count++;
    if (count === 0) return "unchecked";
    if (count === genera.size) return "checked";
    return "indeterminate";
  };

  const hasFilters = selectedGenera.size > 0 || flightFilterEnabled;

  // Apply FlexSearch, genus, and flight-time filters to produce the final
  // result list. With no search term and no filter active, we show this
  // view's normal subset (common species on the main page, less-common on
  // the "More" page). Once any filter is active, it operates over the
  // *entire* dataset instead, so a species can be found/filtered regardless
  // of which page it normally lives on. A family split always stays on its
  // own page's species, except when searching named family lists.
  const filtered = useMemo(() => {
    const useAll = search.trim() ? !splitSearch : hasFilters && !familySplit;
    let base = useAll ? wildlife : visibleWildlife;

    if (search.trim() && indexRef.current) {
      // Search across all three indexed fields and union the matching IDs.
      const results = indexRef.current.search(search.trim(), { limit: 1000, enrich: false });
      const matchedIds = new Set(results.flatMap(r => r.result));
      base = base.filter(w => matchedIds.has(w.id));
    }

    if (selectedGenera.size > 0) {
      base = base.filter(w => {
        const genus = w.scientific_name ? w.scientific_name.split(" ")[0] : null;
        return !!genus && selectedGenera.has(genus);
      });
    }

    if (flightFilterEnabled && expectedIds) {
      base = base.filter(w => expectedIds.has(w.id));
    }

    return [...base].sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [search, wildlife, visibleWildlife, hasFilters, familySplit, splitSearch, selectedGenera, flightFilterEnabled, expectedIds]);

  // Persist the current result order so the species detail page can offer
  // next/previous navigation through this same filtered list.
  useEffect(() => {
    sessionStorage.setItem(FILTERED_ORDER_PREFIX + type, JSON.stringify(filtered.map(w => w.id)));
  }, [type, filtered]);

  return (
    <>
      {/* Hero */}
      <section className="relative w-full overflow-hidden h-130">
        <div
          className="absolute inset-0 bg-no-repeat bg-cover"
          style={{
            backgroundImage: `url('${heroImage}')`,
            backgroundPosition: heroPosition
          }}
        >
          <div className="absolute inset-0 bg-black/10" />
        </div>
        <div className="relative z-10 flex h-full items-center px-[8%]">
          <div className="max-w-2xl">
            <h2 className="font-[Cormorant_Garamond] italic text-5xl lg:text-7xl font-semibold tracking-wide leading-none text-shadow-[2px_2px_8px_rgba(0,0,0,1)] text-sand-50">
              {title}
            </h2>
            {!hideBcna && (
              <p className="font-[playfair-display] ml-20 lg:ml-50 mt-2 italic text-gray-200">
                BCNA nature photo inventory
              </p>
            )}
          </div>
        </div>

        {heroQr && (
          <img
            src={heroQr}
            alt={`QR code linking to this ${type} page`}
            className="absolute z-10 w-24 h-24 rounded-lg shadow-lg right-4 top-4 md:w-32 md:h-32 md:right-6 md:top-6"
          />
        )}

        {/* Hero page nav */}
        <div className="absolute bottom-0 left-0 right-0 z-10 flex justify-center gap-8 px-[8%] py-4 bg-black/30">
          {navLinks.map(link => (
            <NavLink
              key={link.name}
              to={`/${type}/${link.path}`}
              className="font-sans text-sm tracking-wide uppercase transition-colors text-sand-50 hover:text-sand-200"
            >
              {link.name}
            </NavLink>
          ))}
          {extraLinks.map(link => (
            <NavLink
              key={link.name}
              to={`/${type}/${link.path}`}
              className="font-sans text-sm tracking-wide uppercase transition-colors text-sand-50 hover:text-sand-200"
            >
              {link.name}
            </NavLink>
          ))}
        </div>
      </section>

      {offlineDownload && <OfflineDownload dataset={type} label={sites.find(s => s.id === type)?.label ?? title} />}

      <div className="p-5">
        <div className="flex gap-5 mx-auto max-w-375">
          {/* Sidebar - Desktop Only */}
          <div className="hidden md:flex md:flex-col gap-5 w-70 shrink-0">
            <aside className="p-5 font-serif border rounded border-sand-200 bg-sand-100 h-max">
              <div className="flex items-center justify-between mb-5 ml-2">
                <h5 className="font-['Montserrat',sans-serif] text-sand-300 text-xs font-semibold tracking-widest uppercase">
                  Filters
                </h5>
                {hasFilters && (
                  <button
                    onClick={() => {
                      setSelectedGenera(new Set());
                      setFlightFilterEnabled(false);
                    }}
                    className="text-xs text-sand-400 hover:text-sand-600 transition-colors"
                  >
                    Clear all
                  </button>
                )}
              </div>
              {[...familyMap.entries()].map(([family, genera]) => (
                <FamilyFilter
                  key={family}
                  family={family}
                  genera={genera}
                  openFamilies={openFamilies}
                  setOpenFamilies={setOpenFamilies}
                  familyChecked={familyState(family)}
                  toggleFamily={toggleFamily}
                  selectedGenera={selectedGenera}
                  toggleGenus={toggleGenus}
                />
              ))}
              {showFlightTimeFilter && (
                <FlightTimeFilter
                  enabled={flightFilterEnabled}
                  setEnabled={setFlightFilterEnabled}
                  date={flightDate}
                  setDate={setFlightDate}
                  zone={flightPlace}
                  setZone={setFlightZone}
                  showZone={flightTimeZones}
                  sites={flightSites ? siteOptions : null}
                />
              )}
            </aside>

            {/* A family split's link to the other page (e.g. Damselflies)
                sits here on desktop; on mobile it's next to the Filters button. */}
            {familySplit && !familyLists && (
              <NavLink
                to={moreView ? `/${type}` : `/${type}/more`}
                className="font-serif italic text-sand-400 text-sm text-left hover:text-sand-600 transition-colors"
              >
                {moreView ? backLabel : moreLabel}
              </NavLink>
            )}

            {useDisplayList && !moreView && admin && (
              <button
                onClick={() => setShowEditDisplayList(true)}
                className="font-serif italic text-sand-400 text-sm text-left hover:text-sand-600 transition-colors"
              >
                Edit display list
              </button>
            )}

            {showLocationsMap && isDesktop && <LocationsMap type={type} />}
          </div>

          {/* Main content */}
          <main className="w-full min-w-0">
            {/* Mobile Filter Button */}
            <div className="flex items-center justify-between mb-4 md:hidden">
              <button
                onClick={() => setShowMobileFilters(true)}
                className="flex items-center gap-2 px-4 py-2 font-medium transition-colors border rounded-lg bg-sand-100 border-sand-200 text-sand-600 hover:bg-sand-200"
              >
                <Filter size={18} />
                Filters
                {hasFilters && (
                  <span className="bg-sand-400 text-white text-xs px-2 py-0.5 rounded-full">
                    {selectedGenera.size + (flightFilterEnabled ? 1 : 0)}
                  </span>
                )}
              </button>

              <div className="flex items-center gap-4">
                {hasFilters && (
                  <button
                    onClick={() => {
                      setSelectedGenera(new Set());
                      setFlightFilterEnabled(false);
                    }}
                    className="text-sm transition-colors text-sand-400 hover:text-sand-600"
                  >
                    Clear all
                  </button>
                )}
                {familySplit && !familyLists && (
                  <NavLink
                    to={moreView ? `/${type}` : `/${type}/more`}
                    className="font-serif italic transition-colors text-sand-400 hover:text-sand-600"
                  >
                    {moreView ? backLabel : moreLabel}
                  </NavLink>
                )}
              </div>
            </div>

            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={`Search ${familyLists ? "all " : ""}${(splitSearch ? visibleWildlife : wildlife).length.toLocaleString()} ${
                splitSearch && moreView ? moreLabel.toLowerCase() : type
              }…`}
              className="w-full font-serif bg-white px-3 py-2.5 text-xl rounded border border-sand-200 placeholder:text-sand-200 placeholder:italic outline-none focus:ring-2 focus:ring-sand-400 focus:ring-opacity-30"
            />

            {/* Named "More" lists get a row of page selectors, the main page first. */}
            {moreLists.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-4">
                {[{ key: null, label: mainLabel }, ...moreLists].map(l => (
                  <NavLink
                    key={l.label}
                    to={l.key ? `/${type}/more/${l.key}` : `/${type}`}
                    className={`px-4 py-1.5 font-serif text-sm rounded-full border transition-colors ${
                      (moreList ?? null) === l.key
                        ? "bg-sand-400 border-sand-400 text-white"
                        : "bg-white border-sand-200 text-sand-600 hover:bg-sand-100"
                    }`}
                  >
                    {l.label}
                  </NavLink>
                ))}
              </div>
            )}

            {showLocationsMap && !isDesktop && (
              <div className="mt-5">
                <LocationsMap type={type} />
              </div>
            )}

            <div className="flex flex-wrap gap-5 mt-5">
              {admin && <AddCard wildlifeType={type} label={label} />}
              {filtered.map(w => (
                <Result
                  key={w.id}
                  wildlifeType={type}
                  id={w.id}
                  name={w.name}
                  sub={w.scientific_name}
                  image={w.thumbnail_id}
                />
              ))}
            </div>

            {filtered.length === 0 && (
              <p className="mt-10 font-serif italic text-center text-sand-400">
                {moreList && !search.trim() && !hasFilters
                  ? `No ${type} on this page yet`
                  : `No ${type} found for "${search}"`}
              </p>
            )}

            {useDisplayList && !moreView && moreLists.length === 0 && (
              <div className="mt-8 text-center">
                <NavLink
                  to={`/${type}/more`}
                  className="font-serif italic text-sand-400 hover:text-sand-600 transition-colors"
                >
                  {moreLabel}
                </NavLink>
              </div>
            )}

            {useDisplayList && moreView && (
              <div className="mt-8 text-center">
                <NavLink
                  to={`/${type}`}
                  className="font-serif italic text-sand-400 hover:text-sand-600 transition-colors"
                >
                  {backLabel}
                </NavLink>
              </div>
            )}
          </main>
        </div>
      </div>

      {showEditDisplayList && (
        <EditDisplayListModal
          allWildlife={wildlife}
          commonIds={effectiveCommonIds ?? new Set()}
          mainLabel={mainLabel}
          moreLists={moreLists}
          lists={Object.fromEntries(Object.entries(namedLists).map(([key, ids]) => [key, [...ids]]))}
          listsBySize={listsBySize}
          onSave={saveDisplayList}
          onClose={() => setShowEditDisplayList(false)}
        />
      )}

      {/* Mobile Filters Modal */}
      <div
        className={`fixed inset-0 z-50 md:hidden ${showMobileFilters ? "bg-black bg-opacity-20" : "bg-transparent pointer-events-none"}`}
        onClick={() => setShowMobileFilters(false)}
      >
        <div
          className={`fixed inset-y-0 left-0 w-full max-w-sm bg-white shadow-xl transform transition-transform duration-300 ease-in-out flex flex-col ${showMobileFilters ? "translate-x-0" : "-translate-x-full"}`}
          onClick={e => e.stopPropagation()}
        >
          <div
            className={`flex flex-col h-full ${showMobileFilters ? "opacity-100" : "opacity-0 pointer-events-none"}`}
          >
            <div className="flex items-center justify-between p-4 border-b border-sand-200">
              <h3 className="font-['Montserrat',sans-serif] text-sand-600 text-lg font-semibold">Filters</h3>
              <button
                onClick={() => setShowMobileFilters(false)}
                className="p-2 transition-colors text-sand-400 hover:text-sand-600"
              >
                <X size={24} />
              </button>
            </div>

            <div className="flex-1 p-4 overflow-y-auto">
              <div className="font-serif">
                {[...familyMap.entries()].map(([family, genera]) => (
                  <FamilyFilter
                    key={family}
                    family={family}
                    genera={genera}
                    openFamilies={openFamilies}
                    setOpenFamilies={setOpenFamilies}
                    familyChecked={familyState(family)}
                    toggleFamily={toggleFamily}
                    selectedGenera={selectedGenera}
                    toggleGenus={toggleGenus}
                  />
                ))}
                {showFlightTimeFilter && (
                  <FlightTimeFilter
                    enabled={flightFilterEnabled}
                    setEnabled={setFlightFilterEnabled}
                    date={flightDate}
                    setDate={setFlightDate}
                    zone={flightPlace}
                    setZone={setFlightZone}
                    showZone={flightTimeZones}
                    sites={flightSites ? siteOptions : null}
                  />
                )}
              </div>
            </div>

            <div className="p-4 border-t border-sand-200">
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setSelectedGenera(new Set());
                    setFlightFilterEnabled(false);
                  }}
                  className="flex-1 px-4 py-2 transition-colors border rounded-lg border-sand-300 text-sand-600 hover:bg-sand-50"
                >
                  Clear All
                </button>
                <button
                  onClick={() => setShowMobileFilters(false)}
                  className="flex-1 px-4 py-2 text-white transition-colors rounded-lg bg-sand-400 hover:bg-sand-500"
                >
                  Apply Filters
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
