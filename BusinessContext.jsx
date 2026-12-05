/**
 * BusinessContext
 *
 * Stores the confirmed business profile for the authenticated user.
 * Each user's data is stored under their user ID in localStorage,
 * providing isolation between different business owners on the same device.
 *
 * Shape of a businessProfile:
 * {
 *   // Step 1 — Identity
 *   businessName, industry, description, website,
 *   socialLinks: { instagram, facebook, twitter, linkedin },
 *   businessStage,          // 'startup' | 'growing' | 'established'
 *
 *   // Step 2 — Market
 *   location: { city, region, country, method },  // method: 'gps' | 'manual'
 *   targetMarket, productsServices,
 *
 *   // Step 3 — Goals
 *   budgetRange, primaryGoals: string[],
 *
 *   // Step 4 — Documents
 *   uploadedDocs: [{ id, name, type, size, uploadedAt, processingStatus }],
 *
 *   // Step 5 — Confirmed analysis
 *   analysis: {
 *     confirmedFacts: [],   // owner-verified extracted facts
 *     suggestions: [],      // AI-generated, not owner-verified
 *     baseline: {},         // for startups: generated launch baseline
 *     analysisStatus,       // 'none' | 'pending' | 'complete' | 'error'
 *     analyzedAt,
 *   },
 *
 *   onboardingStep,  // which wizard step was last completed (0-5)
 *   confirmedAt,
 * }
 */
import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { useAuth } from './AuthContext';

const BusinessContext = createContext(null);

function profileKey(userId) {
  return `muse_business_${userId}_v1`;
}

function loadProfile(userId) {
  try {
    return JSON.parse(localStorage.getItem(profileKey(userId)) || 'null');
  } catch {
    return null;
  }
}

function saveProfile(userId, profile) {
  localStorage.setItem(profileKey(userId), JSON.stringify(profile));
}

export function BusinessProvider({ children }) {
  const { user } = useAuth();

  const [profile, setProfileState] = useState(() => {
    if (!user) return null;
    return loadProfile(user.id);
  });

  // Re-load profile whenever the authenticated user changes
  useEffect(() => {
    setProfileState(user ? loadProfile(user.id) : null);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateProfile = useCallback((partial) => {
    if (!user) return;
    setProfileState(prev => {
      const next = { ...(prev || {}), ...partial, updatedAt: new Date().toISOString() };
      saveProfile(user.id, next);
      return next;
    });
  }, [user]);

  const confirmProfile = useCallback((finalProfile) => {
    if (!user) return;
    const confirmed = {
      ...finalProfile,
      confirmedAt: new Date().toISOString(),
      onboardingStep: 5,
    };
    saveProfile(user.id, confirmed);
    setProfileState(confirmed);
  }, [user]);

  const resetProfile = useCallback(() => {
    if (!user) return;
    localStorage.removeItem(profileKey(user.id));
    setProfileState(null);
  }, [user]);

  // Reload when user changes (e.g. after sign-in)
  const reloadForUser = useCallback((uid) => {
    setProfileState(loadProfile(uid));
  }, []);

  return (
    <BusinessContext.Provider value={{ profile, updateProfile, confirmProfile, resetProfile, reloadForUser }}>
      {children}
    </BusinessContext.Provider>
  );
}

export function useBusiness() {
  const ctx = useContext(BusinessContext);
  if (!ctx) throw new Error('useBusiness must be used inside BusinessProvider');
  return ctx;
}
