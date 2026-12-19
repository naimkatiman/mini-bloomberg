import { create } from 'zustand';
export type Hover = { sym?: string; x: number; y: number; title?: string; lines?: [string, string][] } | null;
export const useHover = create<{ h: Hover }>(() => ({ h: null }));
export const setHover = (h: Hover) => useHover.setState({ h });
