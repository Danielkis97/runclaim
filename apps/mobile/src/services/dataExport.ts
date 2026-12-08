import { Platform } from "react-native";
import { authFetch } from "./authFetch";

// Downloads /auth/me/export and either triggers a browser save dialog on Web
// or returns the JSON body so a future native build can hand it to the share
// sheet. The endpoint is small enough that streaming is unnecessary.
export async function downloadMyData(): Promise<{ size: number; body: string }> {
  const response = await authFetch("/auth/me/export");
  if (!response.ok) throw new Error(`export_failed_${response.status}`);
  const body = await response.text();

  if (Platform.OS === "web" && typeof document !== "undefined") {
    const blob = new Blob([body], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `runclaim-export-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return { size: body.length, body };
}
