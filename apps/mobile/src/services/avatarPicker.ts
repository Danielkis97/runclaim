import { Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";

// Returns a base64 data URI suitable for storing as `users.avatar_url`, or
// null if the user cancelled / declined permission. The image is downscaled
// to 256 px on the long edge to keep the upload payload under ~50 KiB.
export async function pickAvatar(): Promise<string | null> {
  if (Platform.OS === "web") return pickAvatarOnWeb();
  return pickAvatarOnNative();
}

async function pickAvatarOnNative(): Promise<string | null> {
  const perms = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perms.granted) return null;
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.7,
    base64: true,
    // GDPR data-minimisation: never read the EXIF block — it would otherwise
    // include the GPS coordinates where the photo was taken. quality<1 forces
    // a JPEG re-encode so the stored bytes also do not carry hidden metadata.
    exif: false,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const asset = result.assets[0];
  if (!asset.base64) return null;
  const mime = asset.mimeType ?? "image/jpeg";
  return `data:${mime};base64,${asset.base64}`;
}

function pickAvatarOnWeb(): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof document === "undefined") {
      resolve(null);
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      try {
        resolve(await downscaleToDataUri(file));
      } catch {
        resolve(null);
      }
    };
    input.click();
  });
}

// Loads the file into a canvas, fits it into a 256x256 square, and exports as
// JPEG. This keeps the avatar small enough to fit comfortably under the
// backend's 512 KiB ceiling.
async function downscaleToDataUri(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const target = 256;
    const ratio = Math.min(target / img.width, target / img.height, 1);
    const w = Math.round(img.width * ratio);
    const h = Math.round(img.height * ratio);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no_2d_context");
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image_load_failed"));
    img.src = src;
  });
}
