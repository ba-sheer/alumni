export const like = (s: string): string => `%${s.replace(/[%_\\]/g, "\\$&")}%`;
