// MammalMoreDB.jsx
import { Navigate } from "react-router-dom";
import { WildlifeDB } from "./WildlifeDB";
import { MAMMAL_LISTS } from "../../data/mammalLists";

export function MammalMoreDB({ list }) {
  const current = MAMMAL_LISTS.find(l => l.key === list);
  if (!current) return <Navigate to="/mammals" replace />;

  return (
    <WildlifeDB
      key={current.key}
      type="mammals"
      label="Mammal"
      heroImage="/mammal-hero.jpg"
      heroPosition="50% 50%"
      title={current.title}
      mainLabel="Mammals"
      moreLists={MAMMAL_LISTS}
      moreList={current.key}
    />
  );
}
