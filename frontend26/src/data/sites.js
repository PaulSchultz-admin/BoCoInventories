// sites defines the dataset home pages shared across NavBar, Footer, and the
// per-dataset About/Resources/Glossary pages. A site with `hidden: true`
// still resolves correctly on its own pages (self-lookups fall through to it by
// id) but is left out of the switcher dropdown shown on other datasets' pages.
// A site with `unlisted: true` is also left off the home page's tiles, so
// nothing links to it: it's reachable only by typing its URL.
// A site with `hideBcna: true` gets no BCNA branding (Footer logo/name/links,
// hero "BCNA nature photo inventory" credit) on its own page — meant to be
// temporary, so just remove the flag when it's ready to carry BCNA branding.
// A site with `requireFlightCalendar: true` hides species without a flight
// calendar (no life-zone range in its flight_times.csv) from visitors; admins
// still see them.
export const sites = [
  {
    id: "butterflies",
    path: "/butterflies",
    logo: "/butterfly-logo.png",
    heroImage: "/butterfly-hero.png",
    label: "Butterflies",
    hoverBg: "hover:bg-[#e2f2e7]",
    hideBcna: true,
    requireFlightCalendar: true
  },
  {
    id: "dragonflies",
    path: "/dragonflies",
    logo: "/dragonfly-logo.png",
    heroImage: "/dragonfly-hero.JPG",
    label: "Dragonflies",
    hoverBg: "hover:bg-blue-50",
    hideBcna: true
  },
  {
    id: "wildflowers",
    path: "/wildflowers",
    logo: "/wildflower-logo.png",
    heroImage: "/wildflower-hero.jpg",
    label: "Wildflowers",
    hoverBg: "hover:bg-orange-50",
    hideBcna: true
  },
  {
    id: "lichens",
    path: "/lichens",
    logo: "/lichen-logo.png",
    heroImage: "/lichen-hero.jpg",
    label: "Lichens",
    hoverBg: "hover:bg-teal-50",
    hideBcna: true
  },
  {
    id: "bats",
    path: "/bats",
    logo: "/bat-logo.png",
    heroImage: "/bat-hero.jpg",
    label: "Bats",
    hoverBg: "hover:bg-slate-100",
    hidden: true,
    unlisted: true,
    hideBcna: true
  },
  {
    id: "raptors",
    path: "/raptors",
    logo: "/raptor-logo.jpg",
    heroImage: "/raptor-hero.JPG",
    label: "Raptors",
    hoverBg: "hover:bg-sky-50",
    hideBcna: true
  },
  {
    // Placeholder hero (a copy of home-hero.jpg) until a real photo exists.
    id: "trees",
    path: "/trees",
    logo: "/tree-logo.png",
    heroImage: "/tree-hero.jpg",
    label: "Trees, Shrubs, and Grasses",
    hoverBg: "hover:bg-lime-50",
    hideBcna: true
  },
  {
    id: "mammals",
    path: "/mammals",
    logo: "/mammal-logo.png",
    heroImage: "/mammal-hero.jpg",
    label: "Mammals",
    hoverBg: "hover:bg-amber-50",
    hideBcna: true
  },
  {
    // Not a species dataset: its entries are parks, each with its own photos.
    // Its pages (pages/Parks.jsx, and a park's page via WildlifeDetails) have
    // no NavBar, so it has no logo of its own and stays out of the switcher.
    id: "parks",
    noNavBar: true,
    path: "/parks",
    logo: "/home-hero.jpg",
    heroImage: "/home-hero.jpg",
    label: "Parks",
    hoverBg: "hover:bg-green-50",
    hidden: true,
    hideBcna: true
  }
];
