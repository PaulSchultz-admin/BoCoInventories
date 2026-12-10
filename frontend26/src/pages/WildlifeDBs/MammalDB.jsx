// MammalDB.jsx
import { WildlifeDB } from "./WildlifeDB";

export function MammalDB() {
  return (
    <WildlifeDB
      type="mammals"
      label="Mammal"
      heroImage="/mammal-hero.jpg"
      heroPosition="50% 50%"
      title="Mammals of Boulder County"
    />
  );
}
