"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import {
  DEFAULT_USER_PROFILE,
  sanitizeUserProfile,
  USER_PROFILE_EMAIL_COOKIE,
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

function writeProfileCookie(profile: UserProfilePreferences) {
  const email = profile.email.trim().toLowerCase();

  if (!email) {
    document.cookie = `${USER_PROFILE_EMAIL_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
    return;
  }

  document.cookie = `${USER_PROFILE_EMAIL_COOKIE}=${encodeURIComponent(email)}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

function writeStoredProfile(profile: UserProfilePreferences) {
  window.localStorage.setItem(USER_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  writeProfileCookie(profile);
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

  useEffect(() => {
    writeProfileCookie(profile);
  }, [profile]);

  return { loaded: true, profile, setProfile, updateProfile };
}
