import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { ActiveTab, NotificationSummaryPayload, OverlayPage } from '../types';

type Routes = { focus: string | null; fitness: string | null };

interface NavValue {
  activeTab: ActiveTab;
  setActiveTab: (t: ActiveTab) => void;
  routes: Routes;
  /** sets the in-tab sub page (null = the tab's home) */
  setRoute: (tab: 'focus' | 'fitness', route: string | null) => void;
  /** go to a tab, optionally straight to a sub page; closes overlay pages and the sidebar */
  navigate: (tab: ActiveTab, route?: string | null) => void;
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  page: OverlayPage | null;
  openPage: (p: OverlayPage) => void;
  closePage: () => void;
  card: NotificationSummaryPayload | null;
  setCard: (c: NotificationSummaryPayload | null) => void;
}

const NavCtx = createContext<NavValue | null>(null);

export const NavProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('college');
  const [routes, setRoutes] = useState<Routes>({ focus: null, fitness: null });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [page, setPage] = useState<OverlayPage | null>(null);
  const [card, setCard] = useState<NotificationSummaryPayload | null>(null);

  const setRoute = useCallback((tab: 'focus' | 'fitness', route: string | null) => setRoutes((r) => ({ ...r, [tab]: route })), []);
  const navigate = useCallback((tab: ActiveTab, route?: string | null) => {
    setDrawerOpen(false);
    setPage(null);
    setActiveTab(tab);
    if (route !== undefined && (tab === 'focus' || tab === 'fitness')) setRoutes((r) => ({ ...r, [tab]: route }));
  }, []);
  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const openPage = useCallback((p: OverlayPage) => { setDrawerOpen(false); setPage(p); }, []);
  const closePage = useCallback(() => setPage(null), []);

  const value = useMemo<NavValue>(
    () => ({ activeTab, setActiveTab, routes, setRoute, navigate, drawerOpen, openDrawer, closeDrawer, page, openPage, closePage, card, setCard }),
    [activeTab, routes, setRoute, navigate, drawerOpen, openDrawer, closeDrawer, page, openPage, closePage, card]
  );
  return <NavCtx.Provider value={value}>{children}</NavCtx.Provider>;
};

export function useNav(): NavValue {
  const v = useContext(NavCtx);
  if (!v) throw new Error('useNav must be used inside <NavProvider>');
  return v;
}
