export type PublicResearchRecord = {
  id: string;
  title: string;
  department: string;
  year: number;
  abstract: string;
  status: "Public" | "Restricted";
};

export const publicResearch: PublicResearchRecord[] = [
  {
    id: "smart-campus-energy-analytics",
    title: "Smart campus energy analytics",
    department: "Engineering",
    year: 2026,
    abstract: "An analysis of campus energy use to identify practical opportunities for more efficient operations.",
    status: "Public",
  },
  {
    id: "ai-assisted-literacy-support",
    title: "AI-assisted literacy support",
    department: "Education",
    year: 2025,
    abstract: "A study of digital learning support tools designed to strengthen student literacy outcomes.",
    status: "Public",
  },
  {
    id: "community-health-tracking-insights",
    title: "Community health tracking insights",
    department: "Public Health",
    year: 2024,
    abstract: "A community-focused exploration of health trends and accessible monitoring approaches.",
    status: "Public",
  },
  {
    id: "open-source-learning-analytics",
    title: "Open-source learning analytics",
    department: "Education",
    year: 2026,
    abstract: "An evaluation of open-source analytics for understanding student engagement and learning.",
    status: "Public",
  },
  {
    id: "energy-efficient-irrigation-model",
    title: "Energy-efficient irrigation model",
    department: "Engineering",
    year: 2025,
    abstract: "A model for reducing energy demand in irrigation through smarter scheduling and system design.",
    status: "Public",
  },
  {
    id: "community-health-outbreak-mapping",
    title: "Community health outbreak mapping",
    department: "Public Health",
    year: 2024,
    abstract: "A study exploring how community-level mapping can support public health response planning.",
    status: "Restricted",
  },
];

export const featuredResearch = publicResearch.slice(0, 3);
