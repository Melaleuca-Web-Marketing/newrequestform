"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  DEFAULT_USER_PROFILE,
  sanitizeUserProfile,
  USER_PROFILE_STORAGE_KEY,
  USER_PROFILE_UPDATED_EVENT,
  type UserProfilePreferences,
} from "@/lib/userPreferences";

const DEFAULT_PROFILE_SNAPSHOT = JSON.stringify(DEFAULT_USER_PROFILE);

function getProfileSnapshot() {
  if (typeof window === "undefined") return DEFAULT_PROFILE_SNAPSHOT;
  const storedValue = window.localStorage.getItem(USER_PROFILE_STORAGE_KEY);
  return storedValue ?? DEFAULT_PROFILE_SNAPSHOT;
}

function parseProfileSnapshot(snapshot: string) {
  try {
    return sanitizeUserProfile(JSON.parse(snapshot));
  } catch {
    return DEFAULT_USER_PROFILE;
  }
}

function writeStoredProfile(profile: UserProfilePreferences) {
  window.localStorage.setItem(USER_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  window.dispatchEvent(new CustomEvent(USER_PROFILE_UPDATED_EVENT, { detail: profile }));
}

function subscribeToProfile(onStoreChange: () => void) {
  function handleStorage(event: StorageEvent) {
    if (event.key === USER_PROFILE_STORAGE_KEY) {
      onStoreChange();
    }
  }

  window.addEventListener(USER_PROFILE_UPDATED_EVENT, onStoreChange);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(USER_PROFILE_UPDATED_EVENT, onStoreChange);
    window.removeEventListener("storage", handleStorage);
  };
}

export function useUserProfilePreferences() {
  const profileSnapshot = useSyncExternalStore(
    subscribeToProfile,
    getProfileSnapshot,
    () => DEFAULT_PROFILE_SNAPSHOT
  );
  const profile = useMemo(
    () => parseProfileSnapshot(profileSnapshot),
    [profileSnapshot]
  );

  const setProfile = useCallback((nextProfile: UserProfilePreferences) => {
    const sanitizedProfile = sanitizeUserProfile(nextProfile);
    writeStoredProfile(sanitizedProfile);
  }, []);

  const updateProfile = useCallback(
    (changes: Partial<UserProfilePreferences>) => {
      const nextProfile = sanitizeUserProfile({ ...profile, ...changes });
      writeStoredProfile(nextProfile);
    },
    [profile]
  );

  return { loaded: true, profile, setProfile, updateProfile };
}
