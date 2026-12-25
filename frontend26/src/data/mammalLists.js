// The mammals dataset's named "More" pages (/mammals/more/:key). Each one is
// made up of whole families, so species land on the right page from their
// family field; every other family stays on the main page.
export const MAMMAL_LISTS = [
  {
    key: "small",
    label: "Small Mammals",
    title: "Small Mammals of Boulder County",
    // Voles, woodrats and mice; pocket gophers; pocket mice; jumping mice.
    families: ["Cricetidae", "Geomyidae", "Heteromyidae", "Zapodidae"]
  },
  {
    key: "squirrels",
    label: "Squirrels",
    title: "Squirrels of Boulder County",
    families: ["Sciuridae"]
  }
];
