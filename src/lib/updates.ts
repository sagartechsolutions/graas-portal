/** The kinds of update on the website. The name is what is stored with each post; the rest is how it looks and reads. */
export type UpdateType = { name: string; slug: string; icon: string; tint: string; about: string };
export const UPDATE_TYPES: UpdateType[] = [
  { name: "News", slug: "news", icon: "globe", tint: "bg-ink text-white", about: "What is happening at GRAAS and in robotics and automation." },
  { name: "Weekly update", slug: "weekly", icon: "calendar", tint: "bg-go-soft text-go-deep", about: "One short round-up of the week: what happened and what comes next." },
  { name: "Education", slug: "education", icon: "learn", tint: "bg-[#e7effd] text-[#123f8c]", about: "Lessons, quizzes, courses and learning tools for members." },
  { name: "Industry", slug: "industry", icon: "factory", tint: "bg-[#fdeedd] text-[#86470a]", about: "Automation in real plants, and work offered by companies." },
  { name: "Events", slug: "events", icon: "mic", tint: "bg-[#f0eafb] text-[#533093]", about: "Lectures, workshops, competitions and the conference." },
  { name: "Chapters", slug: "chapters", icon: "people", tint: "bg-[#e0f4f3] text-[#0c5a56]", about: "College and school chapters: how to start one and what they do." },
  { name: "Membership", slug: "membership", icon: "id", tint: "bg-[#fbe9ef] text-[#8b1d47]", about: "Plans, benefits, rules and dates for members." },
  { name: "Achievements", slug: "achievements", icon: "trophy", tint: "bg-[#fdf5cf] text-[#695100]", about: "Awards, winners and members who did something worth telling." },
  { name: "Platform", slug: "platform", icon: "grid", tint: "bg-mist text-ink", about: "New features and changes on the GRAAS website and portal." },
];
/** Posts written before these types existed keep their old word. */
export const updateType = (name: string): UpdateType => UPDATE_TYPES.find((t) => t.name === name) ?? { name, slug: name.toLowerCase().replace(/[^a-z]+/g, "-"), icon: "letter", tint: "bg-mist text-ink", about: "" };
