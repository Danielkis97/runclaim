import AsyncStorage from "@react-native-async-storage/async-storage";
import type { LocalActivity } from "../types/activity";

const STORAGE_KEY = "runclaim.localActivities";
let memoryActivities: LocalActivity[] = [];

export async function saveActivity(activity: LocalActivity): Promise<void> {
  const activities = await getActivities();
  const next = [activity, ...activities.filter((item) => item.id !== activity.id)];
  memoryActivities = next;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
  }
}

export async function getActivities(): Promise<LocalActivity[]> {
  let raw: string | null = null;
  try {
    raw = await AsyncStorage.getItem(STORAGE_KEY);
  } catch {
    return memoryActivities;
  }
  if (!raw) return memoryActivities;
  try {
    return JSON.parse(raw) as LocalActivity[];
  } catch {
    return [];
  }
}

export async function getActivityById(id: string): Promise<LocalActivity | null> {
  const activities = await getActivities();
  return activities.find((activity) => activity.id === id) ?? null;
}

export async function deleteActivity(id: string): Promise<void> {
  const activities = await getActivities();
  const next = activities.filter((activity) => activity.id !== id);
  memoryActivities = next;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
  }
}

export async function clearActivities(): Promise<void> {
  memoryActivities = [];
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {
  }
}
