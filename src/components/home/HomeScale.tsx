/**
 * Home text / icon size (owner, tablet split sample: "थोड़ा बड़ा"). Home sets the scale (SPLIT_HOME_SCALE on a tablet lying down,
 * 1 elsewhere); its parts read the TYPE roles through useHomeType() and multiply their icon / tile sizes by useHomeScale().
 */
import { createContext, useContext, useMemo } from 'react';
import { scaleType, TYPE } from '@/lib/designTokens';

export const HomeScaleContext = createContext(1);

export function useHomeScale(): number {
  return useContext(HomeScaleContext);
}

export function useHomeType(): typeof TYPE {
  const k = useContext(HomeScaleContext);
  return useMemo(() => scaleType(k), [k]);
}
