import { createContext } from 'react';
export const MusicSlot = createContext<(slot: HTMLDivElement | null) => void>(
  () => {}
);
