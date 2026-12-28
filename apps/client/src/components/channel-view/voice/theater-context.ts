import { createContext } from 'react';

type TTheaterContext = {
  active: boolean;
  toggle: () => void;
};

export const TheaterContext = createContext<TTheaterContext | null>(null);
