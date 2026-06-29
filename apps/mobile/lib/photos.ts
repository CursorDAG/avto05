// @ts-expect-error expo-image-manipulator добавлен в package.json, модуль станет доступен после `pnpm install` (см. precedent S6).
import * as ImageManipulator from "expo-image-manipulator";
// @ts-expect-error expo-image-picker добавлен в package.json, модуль станет доступен после `pnpm install` (см. precedent S6).
import * as ImagePicker from "expo-image-picker";

export type SelectedPhoto = {
  uri: string;
  width: number;
  height: number;
  mimeType: string;
  sizeBytes: number;
};

export type PickFromGalleryOptions = {
  multiple?: boolean;
  max?: number;
};

const MAX_DIMENSION = 1920;
const COMPRESS_QUALITY = 0.85;
const DEFAULT_MIME = "image/jpeg";

export class PhotoPermissionError extends Error {
  kind: "library" | "camera";
  constructor(kind: "library" | "camera") {
    super(kind === "camera" ? "camera permission denied" : "library permission denied");
    this.name = "PhotoPermissionError";
    this.kind = kind;
  }
}

export async function ensureLibraryPermission(): Promise<boolean> {
  const current = await ImagePicker.getMediaLibraryPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const requested = await ImagePicker.requestMediaLibraryPermissionsAsync();
  return requested.granted;
}

export async function ensureCameraPermission(): Promise<boolean> {
  const current = await ImagePicker.getCameraPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const requested = await ImagePicker.requestCameraPermissionsAsync();
  return requested.granted;
}

export async function pickFromGallery(
  options: PickFromGalleryOptions = {},
): Promise<SelectedPhoto[]> {
  const { multiple = true, max = 12 } = options;
  const ok = await ensureLibraryPermission();
  if (!ok) throw new PhotoPermissionError("library");

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsMultipleSelection: multiple,
    selectionLimit: multiple ? max : 1,
    quality: 1,
    exif: false,
  });

  if (result.canceled) return [];
  const assets = result.assets ?? [];
  const slice = assets.slice(0, max);

  const out: SelectedPhoto[] = [];
  for (const asset of slice) {
    const processed = await compressAsset(asset);
    if (processed) out.push(processed);
  }
  return out;
}

export async function takePhoto(): Promise<SelectedPhoto | null> {
  const ok = await ensureCameraPermission();
  if (!ok) throw new PhotoPermissionError("camera");

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    quality: 1,
    exif: false,
  });
  if (result.canceled) return null;
  const asset = result.assets?.[0];
  if (!asset) return null;
  return compressAsset(asset);
}

async function compressAsset(
  asset: ImagePicker.ImagePickerAsset,
): Promise<SelectedPhoto | null> {
  const width = asset.width ?? 0;
  const height = asset.height ?? 0;
  const longer = Math.max(width, height);

  const actions: ImageManipulator.Action[] = [];
  if (longer > MAX_DIMENSION) {
    if (width >= height) {
      actions.push({ resize: { width: MAX_DIMENSION } });
    } else {
      actions.push({ resize: { height: MAX_DIMENSION } });
    }
  }

  const manipulated = await ImageManipulator.manipulateAsync(asset.uri, actions, {
    compress: COMPRESS_QUALITY,
    format: ImageManipulator.SaveFormat.JPEG,
  });

  const sizeBytes = await resolveSize(manipulated.uri, asset.fileSize);
  if (sizeBytes <= 0) return null;

  return {
    uri: manipulated.uri,
    width: manipulated.width,
    height: manipulated.height,
    mimeType: DEFAULT_MIME,
    sizeBytes,
  };
}

async function resolveSize(uri: string, fallback: number | undefined): Promise<number> {
  if (typeof fallback === "number" && fallback > 0) return fallback;
  try {
    const res = await fetch(uri);
    const blob = await res.blob();
    return blob.size ?? 0;
  } catch {
    return 0;
  }
}
