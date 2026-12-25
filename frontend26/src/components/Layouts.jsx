import { useEffect, useState, useContext } from "react";
import { Outlet, useParams, Link, NavLink, useLocation } from "react-router-dom";
import { Footer } from "./Footer";
import { NavBar } from "./NavBar";
import { sites } from "../data/sites";
import { AdminContext } from "../services/adminContext";
import apiService from "../services/apiService";
import { ButterflyDB } from "../pages/WildlifeDBs/ButterflyDB";
import { DragonflyDB } from "../pages/WildlifeDBs/DragonflyDB";
import { WildflowerDB } from "../pages/WildlifeDBs/WildflowerDB";
import { LichenDB } from "../pages/WildlifeDBs/LichenDB";
import { BatDB } from "../pages/WildlifeDBs/BatDB";
import { RaptorDB } from "../pages/WildlifeDBs/RaptorDB";
import { TreeDB } from "../pages/WildlifeDBs/TreeDB";
import { MammalDB } from "../pages/WildlifeDBs/MammalDB";
import { MammalMoreDB } from "../pages/WildlifeDBs/MammalMoreDB";
import { TreeMoreDB } from "../pages/WildlifeDBs/TreeMoreDB";
import { DamselflyDB } from "../pages/WildlifeDBs/DamselflyDB";
import { ButterflyMoreDB } from "../pages/WildlifeDBs/ButterflyMoreDB";
import { COPYRIGHT_PAGES } from "../data/copyrightPages";
import { ChevronDown } from "lucide-react";
import { RaptorMoreDB } from "../pages/WildlifeDBs/RaptorMoreDB";
import { WildflowerMoreDB } from "../pages/WildlifeDBs/WildflowerMoreDB";
import { LanguageSwitch } from "./LanguageSwitch";

const DEFAULT_TITLE = "BCNA Wildlife Database";

export const Layout = () => {
  const { category } = useParams();
  const currentSite = sites.find(s => s.id === category);

  // A hideBcna site (see sites.js) also gets a browser-tab title with no
  // BCNA mention, instead of the shared static one from index.html.
  useEffect(() => {
    document.title = currentSite?.hideBcna
      ? `${currentSite.label} of Boulder County`
      : DEFAULT_TITLE;
  }, [currentSite]);

  // A dataset disabled on the home page (see Home.jsx) is closed to visitors
  // on every one of its pages, not just left off the home page and switcher,
  // so a bookmark or shared link can't reach it. Admins still see it. Nothing
  // renders until both the disabled list and the admin check have loaded, so
  // the dataset never flashes into view.
  const { admin, loading: adminLoading } = useContext(AdminContext);
  const [disabledIds, setDisabledIds] = useState(null);
  useEffect(() => {
    apiService
      .getHomeDatasets()
      .then(data => setDisabledIds(data?.disabled ?? []))
      .catch(() => setDisabledIds([]));
  }, []);
  const ready = disabledIds !== null && !adminLoading;
  const closed = ready && !admin && disabledIds.includes(category);

  return (
    <div className="flex flex-col min-h-screen">
      {!currentSite?.noNavBar && <NavBar />}
      <main className="flex-1">
        {!ready ? null : closed ? (
          <div className="px-5 py-20 text-center">
            <p className="mb-4 font-serif text-lg text-sand-600">This guide isn't available right now.</p>
            <Link to="/" className="font-serif italic text-sand-400 hover:text-sand-600">
              ← Back to Boulder County Inventories
            </Link>
          </div>
        ) : (
          <Outlet />
        )}
      </main>
      <Footer />
    </div>
  );
};

// HomeLayout wraps the site landing page and its own About/Contact pages.
// It has no NavBar: About and Contact sit in the hero's upper-right corner
// instead (plus a Home link when not already on the home page).
export const HomeLayout = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = "Boulder County Inventories";
  }, []);

  // Smaller, tighter links below sm so the whole row fits a phone; it wraps
  // rather than overflowing if it still doesn't (tiny screens, Spanish).
  const linkClass = "font-sans text-xs sm:text-sm sm:tracking-wide uppercase transition-colors text-sand-50 hover:text-sand-200 text-shadow-[1px_1px_4px_rgba(0,0,0,0.9)]";

  return (
    <div className="flex flex-col min-h-screen">
      <main className="relative flex-1">
        <nav className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between gap-x-3 px-[4%] py-5">
          {pathname !== "/" ? <Link to="/" className={linkClass}>Home</Link> : <span />}
          <div className="flex flex-wrap justify-end gap-x-3 gap-y-1 sm:gap-x-8">
            <NavLink to="/about" className={linkClass}>About</NavLink>
            <CopyrightsMenu linkClass={linkClass} />
            <NavLink to="/contact" className={linkClass}>Contact</NavLink>
            <LanguageSwitch className={linkClass} />
          </div>
        </nav>
        <Outlet />
      </main>
      <Footer hideBcna />
    </div>
  );
};

// CopyrightsMenu is the home nav's Copyrights dropdown. It opens on hover
// (desktop) or click (touch). Admin-only entries stay listed but grayed out
// and unclickable until an admin logs in. On phones the panel is placed against
// the nav bar instead of the button, so it can't run off the left edge.
const CopyrightsMenu = ({ linkClass }) => {
  const { admin } = useContext(AdminContext);
  const [open, setOpen] = useState(false);
  return (
    <div className="sm:relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`${linkClass} flex items-center gap-1 cursor-pointer`}
      >
        Copyrights
        <ChevronDown size={14} strokeWidth={2} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute right-[4%] sm:right-0 sm:pt-2 top-full w-64" role="menu">
          <div className="flex flex-col p-2 bg-white border border-gray-100 shadow-lg rounded-xl">
            {COPYRIGHT_PAGES.map(c =>
              c.adminOnly && !admin ? (
                <span
                  key={c.page}
                  role="menuitem"
                  aria-disabled="true"
                  title="Admin login required"
                  className="px-3 py-2 font-sans text-sm rounded-lg cursor-not-allowed text-sand-300"
                >
                  {c.label}
                </span>
              ) : (
                <Link
                  key={c.page}
                  to={`/copyright/${c.path}`}
                  onClick={() => setOpen(false)}
                  role="menuitem"
                  className="px-3 py-2 font-sans text-sm transition-colors rounded-lg text-sand-600 hover:bg-sand-50 hover:text-sand-800"
                >
                  {c.label}
                </Link>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const WildlifeLayout = () => <Outlet />;

export const DynamicDBRouter = () => {
  const { category } = useParams();

  // Map the URL string to your specific components
  const components = {
    butterflies: <ButterflyDB />,
    dragonflies: <DragonflyDB />,
    wildflowers: <WildflowerDB />,
    lichens: <LichenDB />,
    bats: <BatDB />,
    raptors: <RaptorDB />,
    trees: <TreeDB />,
    mammals: <MammalDB />,
  };

  // Return the correct component, or a 404/Fallback if the category doesn't exist
  return components[category] || <div className="p-10">Category not found.</div>;
}

// DynamicMoreDBRouter renders a category's "More" page — the less-common
// species grid linked from the main page's "More" link. Only categories that
// opt into a split have one: a display list (raptors), a family split
// (dragonflies, whose "More" page is Damselflies), or several named lists at
// /more/:list (wildflowers: Spring, Alpine, ...; butterflies: Medium, Small;
// mammals: Small Mammals, Squirrels, which are split by family).
export const DynamicMoreDBRouter = () => {
  const { category, list } = useParams();

  const components = {
    butterflies: <ButterflyMoreDB list={list} />,
    dragonflies: <DamselflyDB />,
    mammals: <MammalMoreDB list={list} />,
    raptors: <RaptorMoreDB />,
    wildflowers: <WildflowerMoreDB list={list} />,
    trees: <TreeMoreDB list={list} />
  };

  return components[category] || <div className="p-10">This category has no "More" page.</div>;
};