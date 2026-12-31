// Fake payload generator for the spike: n items per section. phone/email are NOT public today (T-412).
const ym = (i) => `${2024 - Math.floor(i * 0.7)}-0${1 + (i % 9)}-01`;
export const fake = (n) => ({
  name: 'Jane Doe', headline: 'Staff engineer', location: 'Barcelona', summary: 'Builds things.', phone: '+34 600 000 000', email: 'jane@example.com',
  experiences: Array.from({ length: n }, (_, i) => ({ company: `Company ${i + 1}`, role: `Role ${i + 1}`, startDate: ym(i + 2), endDate: i ? ym(i) : null })),
  education: Array.from({ length: Math.max(1, Math.ceil(n / 3)) }, (_, i) => ({ institution: `University ${i + 1}`, degree: `Degree ${i + 1}`, startDate: ym(i + 9), endDate: ym(i + 6) })),
  skills: Array.from({ length: n * 3 }, (_, i) => ({ name: `Skill ${i + 1}`, category: ['Languages', 'Cloud', 'Data', 'Practices'][i % 4], proficiency: ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'][(i * 7) % 4] })),
  projects: Array.from({ length: Math.ceil(n * 1.2) }, (_, i) => ({ name: `Project ${i + 1}`, startDate: ym(i + 3), endDate: i % 3 ? ym(i) : null })),
});
