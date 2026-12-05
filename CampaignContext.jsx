/**
 * CampaignContext — intent locking and campaign persistence.
 *
 * DESIGN PRINCIPLES
 * ─────────────────
 * 1. lockedIntent: set once when the user submits the brief. Fields here are
 *    treated as inviolable constraints by the AI generation step. The user
 *    can only change them by clicking "Edit Brief" (Step 0), which clears
 *    all generated content but preserves the raw form values for re-editing.
 *
 * 2. generatedContent: produced by Agnes AI. Fully editable by the user.
 *    Regeneration always re-reads lockedIntent — never overwrites it.
 *
 * 3. violationFlags: set by the frontend validation step after generation.
 *    Each flag names a locked constraint that the AI output may have broken.
 *
 * 4. Persistence: each draft is stored under
 *      muse_campaign_draft_${userId}_v1
 *    in localStorage. One draft per user (the current in-progress campaign).
 *    "Saving" overwrites the draft; starting a new campaign clears it.
 *
 * localStorage key schema
 * ────────────────────────
 * muse_campaign_draft_${userId}_v1  →  CampaignDraft object (see shape below)
 *
 * CampaignDraft shape
 * ────────────────────
 * {
 *   id: string,              // random ID assigned when brief is first locked
 *   createdAt: ISO string,
 *   updatedAt: ISO string,
 *   status: 'briefing' | 'locked' | 'generating' | 'reviewing' | 'approved',
 *
 *   // ── Raw form values (always editable, even after locking) ──────────────
 *   formValues: {
 *     campaignName: string,
 *     selectedChannels: string[],
 *     budget: string,
 *     objective: string,       // the freeform "Brief / Objective" textarea
 *     // Structured intent fields (Step 0 extended form):
 *     product: string,         // what is being promoted
 *     offer: string,           // discount, deal, or incentive (e.g. "20% off")
 *     audience: string,        // who this is for
 *     cta: string,             // call to action
 *     startDate: string,       // campaign start date (user-provided, freeform)
 *     endDate: string,         // campaign end date
 *     tone: string,            // e.g. "playful", "professional", "urgent"
 *     explicitConstraints: string,  // anything AI must not change or invent
 *   },
 *
 *   // ── Locked intent (snapshot of formValues at "Brief the Team" time) ────
 *   // Once set, only changed when user explicitly edits the brief.
 *   lockedIntent: { ...same shape as formValues } | null,
 *
 *   // ── AI-generated content (editable, regeneratable) ───────────────────
 *   generatedContent: {
 *     [language: string]: {
 *       headline: string,
 *       subheadline: string,
 *       body: string,
 *       cta: string,
 *       subject: string,           // for email
 *       editedFields: string[],    // which fields have been manually edited
 *       editedAt: ISO string | null,
 *     }
 *   } | null,
 *
 *   // ── Validation flags (set after generation) ──────────────────────────
 *   // Array of { field, expected, found, severity: 'error'|'warning' }
 *   violationFlags: [],
 * }
 */

import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { useAuth } from './AuthContext';

const CampaignContext = createContext(null);

// ─── Storage helpers ──────────────────────────────────────────────────────────

function draftKey(userId) {
  return `muse_campaign_draft_${userId}_v1`;
}

function loadDraft(userId) {
  try {
    return JSON.parse(localStorage.getItem(draftKey(userId)) || 'null');
  } catch {
    return null;
  }
}

function saveDraft(userId, draft) {
  localStorage.setItem(draftKey(userId), JSON.stringify(draft));
}

function newId() {
  return `camp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

// ─── Blank form values ────────────────────────────────────────────────────────

export const BLANK_FORM = {
  campaignName: '',
  selectedChannels: [],
  budget: '',
  objective: '',
  product: '',
  offer: '',
  audience: '',
  cta: '',
  startDate: '',
  endDate: '',
  tone: '',
  requiredWording: '',      // brand phrases / legal copy AI must include verbatim
  explicitConstraints: '',  // things AI must not do or change
};

// ─── Provider ─────────────────────────────────────────────────────────────────

export function CampaignProvider({ children }) {
  const { user } = useAuth();

  const [draft, setDraftState] = useState(() =>
    user ? loadDraft(user.id) : null
  );

  // Re-load when the authenticated user changes
  useEffect(() => {
    setDraftState(user ? loadDraft(user.id) : null);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Internal helper — persists and updates state in one call
  const persist = useCallback((updater) => {
    if (!user) return;
    setDraftState(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      const withTimestamp = { ...next, updatedAt: new Date().toISOString() };
      saveDraft(user.id, withTimestamp);
      return withTimestamp;
    });
  }, [user]);

  /**
   * startNewCampaign — initialise a blank draft, discarding any previous one.
   */
  const startNewCampaign = useCallback(() => {
    persist({
      id: newId(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'briefing',
      formValues: { ...BLANK_FORM },
      lockedIntent: null,
      generatedContent: null,
      violationFlags: [],
    });
  }, [persist]);

  /**
   * updateFormValues — called on every form-field change in Step 0.
   * Safe to call frequently; does NOT lock the intent yet.
   */
  const updateFormValues = useCallback((partial) => {
    persist(prev => ({
      ...(prev || {
        id: newId(),
        createdAt: new Date().toISOString(),
        status: 'briefing',
        lockedIntent: null,
        generatedContent: null,
        violationFlags: [],
      }),
      formValues: { ...(prev?.formValues || BLANK_FORM), ...partial },
    }));
  }, [persist]);

  /**
   * lockIntent — snapshot formValues into lockedIntent.
   * Called when the user presses "Brief the Team".
   * If lockedIntent already exists, this replaces it and clears generated content.
   */
  const lockIntent = useCallback(() => {
    persist(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        status: 'locked',
        lockedIntent: { ...prev.formValues },
        // Clear any previously generated content when brief is re-locked
        generatedContent: null,
        violationFlags: [],
      };
    });
  }, [persist]);

  /**
   * unlockIntent — allow the user to edit the brief again.
   * Clears lockedIntent but preserves formValues for editing.
   * Does NOT clear generatedContent yet — that happens on re-lock.
   */
  const unlockIntent = useCallback(() => {
    persist(prev => ({
      ...prev,
      status: 'briefing',
      lockedIntent: null,
    }));
  }, [persist]);

  /**
   * setGeneratedContent — store AI-generated output.
   * Merges into existing generatedContent (so multiple languages accumulate).
   * Resets editedFields and editedAt to mark fresh AI output.
   */
  const setGeneratedContent = useCallback((language, content) => {
    persist(prev => ({
      ...prev,
      status: 'reviewing',
      generatedContent: {
        ...(prev?.generatedContent || {}),
        [language]: { ...content, editedFields: [], editedAt: null },
      },
    }));
  }, [persist]);

  /**
   * editGeneratedContent — user edits one or more generated fields.
   * Tracks which individual fields were edited (editedFields array).
   * editedAt records the timestamp of the latest edit.
   */
  const editGeneratedContent = useCallback((language, partial) => {
    persist(prev => {
      const existing = prev?.generatedContent?.[language] || {};
      const editedFields = [
        ...(existing.editedFields || []),
        ...Object.keys(partial).filter(k => !['editedFields', 'editedAt'].includes(k)),
      ];
      return {
        ...prev,
        generatedContent: {
          ...(prev?.generatedContent || {}),
          [language]: {
            ...existing,
            ...partial,
            editedFields: [...new Set(editedFields)],
            editedAt: new Date().toISOString(),
          },
        },
      };
    });
  }, [persist]);

  /**
   * setViolationFlags — replace the entire violation list.
   */
  const setViolationFlags = useCallback((flags) => {
    persist(prev => ({ ...prev, violationFlags: flags }));
  }, [persist]);

  /**
   * approveCampaign — mark the draft as approved.
   */
  const approveCampaign = useCallback(() => {
    persist(prev => ({ ...prev, status: 'approved' }));
  }, [persist]);

  /**
   * clearDraft — wipe the draft entirely (start over).
   */
  const clearDraft = useCallback(() => {
    if (user) localStorage.removeItem(draftKey(user.id));
    setDraftState(null);
  }, [user]);

  return (
    <CampaignContext.Provider value={{
      draft,
      startNewCampaign,
      updateFormValues,
      lockIntent,
      unlockIntent,
      setGeneratedContent,
      editGeneratedContent,
      setViolationFlags,
      approveCampaign,
      clearDraft,
    }}>
      {children}
    </CampaignContext.Provider>
  );
}

export function useCampaign() {
  const ctx = useContext(CampaignContext);
  if (!ctx) throw new Error('useCampaign must be used inside CampaignProvider');
  return ctx;
}
