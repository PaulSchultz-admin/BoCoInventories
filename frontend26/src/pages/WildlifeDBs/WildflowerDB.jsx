import { WildlifeDB } from "./WildlifeDB";
import { WILDFLOWER_LISTS } from "../../data/wildflowerLists";

export function WildflowerDB() {
  return (
    <WildlifeDB
      type="wildflowers"
      label="Wildflower"
      heroImage="/wildflower-hero.jpg"
      heroPosition="25% 50%" 
      title="Wildflowers of Boulder County"
      showFlightTimeFilter
      useDisplayList
      moreLists={WILDFLOWER_LISTS}
      offlineDownload
    />
  );
}