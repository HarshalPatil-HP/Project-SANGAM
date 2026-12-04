import React, { useEffect } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { LiveShell } from './components/LiveShell';

import { AccountPage } from './pages/AccountPage';
import { LiveEventsPage } from './pages/LiveEventsPage';
import { LiveCommunityPage } from './pages/LiveCommunityPage';
import { LandingPage } from './pages/LandingPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function NotFoundPage() {
  return (
    <div className="max-w-xl mx-auto px-gutter-md lg:px-page-margin py-gutter-xl">
      <div className="bg-light-surface-container-lowest border border-light-on-surface p-gutter-lg flex flex-col gap-gutter-md">
        <span className="font-mono text-mono-sm text-light-on-surface-variant uppercase">
          PAGE NOT FOUND
        </span>
        <h1 className="font-headline text-headline-lg text-light-on-surface">
          We could not find that route
        </h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Return to the event directory or team builder to keep browsing live hackathons.
        </p>
        <div className="flex flex-wrap gap-gutter-sm">
          <Link
            to="/explore"
            className="px-gutter-md min-h-[44px] inline-flex items-center bg-light-primary text-light-on-primary font-label text-label-md"
          >
            Explore Hackathons
          </Link>
          <Link
            to="/teams"
            className="px-gutter-md min-h-[44px] inline-flex items-center border border-light-on-surface font-label text-label-md"
          >
            Open Team Builder
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (

      <BrowserRouter>
        <ScrollToTop />
        <LiveShell>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/explore" element={<LiveEventsPage />} />
            <Route path="/events/:id" element={<LiveEventsPage />} />
            <Route path="/teams" element={<LiveEventsPage />} />
            <Route path="/teams/:id" element={<LiveEventsPage />} />
            <Route path="/workspace" element={<LiveEventsPage />} />
            <Route path="/dashboard" element={<LiveEventsPage />} />
            <Route path="/profile" element={<AccountPage />} />
            <Route path="/auth" element={<AccountPage />} />
            <Route path="/account" element={<AccountPage />} />
            <Route path="/live-events" element={<LiveEventsPage />} />
            <Route path="/live-community" element={<LiveCommunityPage />} />
            <Route path="/report" element={<LiveEventsPage />} />
            <Route path="/ops" element={<LiveCommunityPage />} />
            <Route path="/community" element={<LiveCommunityPage />} />
            <Route path="/host" element={<LiveCommunityPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </LiveShell>
      </BrowserRouter>

  );
}
