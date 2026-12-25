// MammalDB.jsx
import { WildlifeDB } from "./WildlifeDB";
import { MAMMAL_LISTS } from "../../data/mammalLists";

export function MammalDB() {
  return (
    <WildlifeDB
      type="mammals"
      label="Mammal"
      heroImage="/mammal-hero.jpg"
      heroPosition="50% 50%"
      title="Mammals of Boulder County"
      mainLabel="Mammals"
      moreLists={MAMMAL_LISTS}
    />
  );
}
