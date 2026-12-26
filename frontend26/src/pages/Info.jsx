import { useParams } from "react-router-dom";
import { EditableContent } from "../components/EditableContent";
import { sites } from "../data/sites";
import { SightingsHeatMap } from "../components/SightingsHeatMap";

export const Info = () => {
  const { category } = useParams();
  const site = sites.find(s => s.id === category) || sites[0];

  return (
    <div className="font-sans">
      {/* Hero Banner */}
      <div
        className="relative h-[300px] bg-cover bg-center flex items-center justify-center"
        style={{ backgroundImage: `url('${site.heroImage}')` }}
      >
        <div className="absolute inset-0 bg-black opacity-40" />
        <h1 className="relative z-10 p-5 font-serif text-6xl font-bold tracking-wide text-white drop-shadow-lg">
          Science
        </h1>
      </div>

      {/* Main Content */}
      <div className="max-w-[1183px] px-5 mt-14 mb-20 mx-auto">
        <EditableContent page="info" dataset={category} linkGlossary />
        {["dragonflies", "butterflies"].includes(site.id) && <SightingsHeatMap key={site.id} dataset={site.id} />}
      </div>
    </div>
  );
};
