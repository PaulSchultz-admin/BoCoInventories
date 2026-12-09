// TreeDB.jsx
import { WildlifeDB } from "./WildlifeDB";
import { TREE_LISTS } from "../../data/treeLists";

export function TreeDB() {
  return (
    <WildlifeDB
      type="trees"
      label="Plant"
      heroImage="/tree-hero.jpg"
      heroPosition="50% 50%"
      title="Trees, Shrubs, and Grasses of Boulder County"
      useDisplayList
      mainLabel="Trees"
      moreLists={TREE_LISTS}
    />
  );
}
