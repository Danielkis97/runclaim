// expo-file-system v56+ exposes Paths + File classes as the modern surface.
// We need write-string + cache-directory which are both available there.
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { fetchActivityGpx, fetchActivityTcx, fetchBulkExport } from "./routesApi";

type ShareResult = { shared: boolean; reason?: string };

async function shareTextFile(
  filename: string,
  content: string,
  mimeType: string,
  dialogTitle: string,
): Promise<ShareResult> {
  if (Platform.OS === "web") return { shared: false, reason: "unsupported_platform" };
  try {
    const file = new File(Paths.cache, filename);
    if (file.exists) file.delete();
    file.create();
    file.write(content);
    const available = await Sharing.isAvailableAsync();
    if (!available) return { shared: false, reason: "sharing_unavailable" };
    await Sharing.shareAsync(file.uri, { dialogTitle, mimeType, UTI: "public.xml" });
    return { shared: true };
  } catch (err) {
    return { shared: false, reason: (err as Error).message };
  }
}

// Pulls the GPX text from the backend, writes it to a temp file and routes
// through the system share sheet. Mirrors the shape of activityShare.ts so
// callers can rely on the same `{ shared, reason }` contract.
export async function shareActivityGpx(activityId: string): Promise<ShareResult> {
  if (Platform.OS === "web") return { shared: false, reason: "unsupported_platform" };
  try {
    const xml = await fetchActivityGpx(activityId);
    const safeId = activityId.slice(0, 24).replace(/[^a-zA-Z0-9_-]/g, "_");
    return shareTextFile(`runclaim-${safeId}.gpx`, xml, "application/gpx+xml", "Run als GPX teilen");
  } catch (err) {
    return { shared: false, reason: (err as Error).message };
  }
}

export async function shareActivityTcx(activityId: string): Promise<ShareResult> {
  if (Platform.OS === "web") return { shared: false, reason: "unsupported_platform" };
  try {
    const xml = await fetchActivityTcx(activityId);
    const safeId = activityId.slice(0, 24).replace(/[^a-zA-Z0-9_-]/g, "_");
    return shareTextFile(
      `runclaim-${safeId}.tcx`,
      xml,
      "application/vnd.garmin.tcx+xml",
      "Run als TCX teilen",
    );
  } catch (err) {
    return { shared: false, reason: (err as Error).message };
  }
}

export async function shareBulkExport(fmt: "gpx" | "tcx"): Promise<ShareResult> {
  if (Platform.OS === "web") return { shared: false, reason: "unsupported_platform" };
  try {
    const bytes = await fetchBulkExport(fmt);
    const file = new File(Paths.cache, `runclaim-export-${fmt}.zip`);
    if (file.exists) file.delete();
    file.create();
    file.write(bytes);
    const available = await Sharing.isAvailableAsync();
    if (!available) return { shared: false, reason: "sharing_unavailable" };
    await Sharing.shareAsync(file.uri, {
      dialogTitle: `Alle Activities als ${fmt.toUpperCase()} (ZIP)`,
      mimeType: "application/zip",
      UTI: "public.zip-archive",
    });
    return { shared: true };
  } catch (err) {
    return { shared: false, reason: (err as Error).message };
  }
}
