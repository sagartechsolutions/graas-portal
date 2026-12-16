/** Invite levels. They count people who became active, not sign-ups. */
export const LEVELS = [
  { at: 1, name: "Connector" },
  { at: 5, name: "Promoter" },
  { at: 15, name: "Ambassador" },
  { at: 40, name: "Champion" },
];
export const levelOf = (n: number) => [...LEVELS].reverse().find((l) => n >= l.at)?.name ?? null;
