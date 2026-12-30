const availableGuides = import.meta.glob("../../public/files/guides/*.pdf", {
  eager: true,
  query: "?url",
  import: "default",
});

export const availableGuideFiles = new Set(
  Object.keys(availableGuides).map((path) => "/files/guides/" + path.split("/").pop()),
);
