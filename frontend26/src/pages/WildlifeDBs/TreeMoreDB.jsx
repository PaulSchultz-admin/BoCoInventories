// TreeMoreDB.jsx
import { Navigate } from "react-router-dom";
import { WildlifeDB } from "./WildlifeDB";
import { TREE_LISTS } from "../../data/treeLists";

export function TreeMoreDB({ list }) {
  const current = TREE_LISTS.find(l => l.key === list);
  if (!current) return <Navigate to="/trees" replace />;

  return (
    <WildlifeDB
      key={current.key}
      type="trees"
      label="Plant"
      heroImage="/tree-hero.jpg"
      heroPosition="50% 50%"
      title={current.title}
      useDisplayList
      mainLabel="Trees"
      moreLists={TREE_LISTS}
      moreList={current.key}
    />
  );
}
