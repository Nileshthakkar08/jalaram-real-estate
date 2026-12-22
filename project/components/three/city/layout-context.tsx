'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { cityLayout, type CityLayout } from './layout';

/**
 * The city layout for the current zones (localities with listings). Provided inside the Canvas,
 * so every layer (ground, buildings, trees, cars, zones) draws the same city.
 */
const CityLayoutContext = createContext<CityLayout | null>(null);

export function CityLayoutProvider({ layout, children }: { layout: CityLayout; children: ReactNode }) {
  return <CityLayoutContext.Provider value={layout}>{children}</CityLayoutContext.Provider>;
}

/** The provided layout, or the city without zones (the view from the sample apartment). */
export function useCityLayout(): CityLayout {
  return useContext(CityLayoutContext) ?? cityLayout();
}
