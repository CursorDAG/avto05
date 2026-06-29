import { useRouter } from "expo-router";
import { useState } from "react";
import {
  Alert,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { ActionSheet } from "../../components/ActionSheet";
import { PhotoTile } from "../../components/PhotoTile";
import { t } from "../../lib/i18n";
import {
  PhotoPermissionError,
  pickFromGallery,
  takePhoto,
  type SelectedPhoto,
} from "../../lib/photos";
import {
  makeLocalId,
  postDraft,
  usePostDraft,
  type DraftPhoto,
} from "../../lib/state/postDraft";
import { colors, fontSize, radius, spacing } from "../../lib/theme";

import { PostStepLayout } from "./_layout-step";

const TOTAL_STEPS = 5;
const MAX_PHOTOS = 30;

export default function PostPhotosScreen() {
  const router = useRouter();
  const photos = usePostDraft((s) => s.photos);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);

  function toDraft(picked: SelectedPhoto[]): DraftPhoto[] {
    return picked.map((p) => ({ ...p, localId: makeLocalId(), status: "pending" as const }));
  }

  async function handleSource(key: string) {
    setSheetOpen(false);
    if (key === "gallery") {
      try {
        const remainder = MAX_PHOTOS - photos.length;
        if (remainder <= 0) {
          Alert.alert(t.post.photos.max);
          return;
        }
        const picked = await pickFromGallery({ multiple: true, max: remainder });
        if (picked.length > 0) postDraft.addPhotos(toDraft(picked));
      } catch (err) {
        if (err instanceof PhotoPermissionError) {
          setPermissionError(t.post.photos.permissionDeniedText);
        } else {
          Alert.alert(t.post.errors.generic);
        }
      }
    } else if (key === "camera") {
      try {
        if (photos.length >= MAX_PHOTOS) {
          Alert.alert(t.post.photos.max);
          return;
        }
        const taken = await takePhoto();
        if (taken) postDraft.addPhotos(toDraft([taken]));
      } catch (err) {
        if (err instanceof PhotoPermissionError) {
          setPermissionError(t.post.photos.permissionDeniedText);
        } else {
          Alert.alert(t.post.errors.generic);
        }
      }
    }
  }

  function confirmRemove(localId: string) {
    Alert.alert(
      t.post.photos.removeConfirm,
      "",
      [
        { text: t.post.cancel, style: "cancel" },
        {
          text: t.post.photos.remove,
          style: "destructive",
          onPress: () => postDraft.removePhoto(localId),
        },
      ],
      { cancelable: true },
    );
  }

  return (
    <PostStepLayout
      step={3}
      total={TOTAL_STEPS}
      title={t.post.photos.title}
      onBack={() => router.back()}
      onNext={() => router.push("/post/description")}
      nextTestID="post-photos-next"
      nextDisabled={photos.length === 0}
    >
      <Text style={styles.hint}>{t.post.photos.hint}</Text>

      {permissionError ? (
        <View style={styles.permissionBox} testID="post-photos-permission-denied">
          <Text style={styles.permissionTitle}>{t.post.photos.permissionDeniedTitle}</Text>
          <Text style={styles.permissionText}>{permissionError}</Text>
          <Pressable
            onPress={() => Linking.openSettings()}
            style={styles.permissionButton}
            testID="post-photos-open-settings"
          >
            <Text style={styles.permissionButtonText}>{t.post.photos.permissionOpenSettings}</Text>
          </Pressable>
        </View>
      ) : null}

      <FlatList
        data={photos}
        keyExtractor={(item) => item.localId}
        numColumns={3}
        scrollEnabled={false}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.grid}
        testID="post-photos-grid"
        ListEmptyComponent={
          <Text style={styles.empty} testID="post-photos-empty">
            {t.post.photos.empty}
          </Text>
        }
        renderItem={({ item, index }) => (
          <View style={styles.cell}>
            <PhotoTile
              photo={item}
              index={index}
              isMain={index === 0}
              mainBadgeLabel={t.post.photos.mainBadge}
              retryLabel={t.post.photos.retry}
              onRemove={confirmRemove}
            />
          </View>
        )}
      />

      <Pressable
        onPress={() => setSheetOpen(true)}
        style={styles.addButton}
        testID="post-photo-add"
        disabled={photos.length >= MAX_PHOTOS}
      >
        <Text style={styles.addButtonText}>+ {t.post.photos.addButton}</Text>
      </Pressable>

      <ActionSheet
        visible={sheetOpen}
        onCancel={() => setSheetOpen(false)}
        onSelect={handleSource}
        cancelLabel={t.post.photos.sourceCancel}
        items={[
          { key: "camera", label: t.post.photos.sourceCamera, testID: "post-photos-source-camera" },
          { key: "gallery", label: t.post.photos.sourceGallery, testID: "post-photos-source-gallery" },
        ]}
        testID="post-photos-action-sheet"
      />
    </PostStepLayout>
  );
}

const styles = StyleSheet.create({
  hint: {
    color: colors.mutedText,
    fontSize: fontSize.sm,
  },
  grid: {
    paddingVertical: spacing[2],
  },
  row: {
    gap: spacing[2],
    marginBottom: spacing[2],
  },
  cell: {
    flex: 1 / 3,
  },
  empty: {
    color: colors.mutedText,
    fontSize: fontSize.sm,
    textAlign: "center",
    paddingVertical: spacing[6],
  },
  addButton: {
    backgroundColor: colors.bgMuted,
    borderRadius: radius.md,
    paddingVertical: spacing[3],
    alignItems: "center",
    marginTop: spacing[2],
  },
  addButtonText: {
    color: colors.brandRed,
    fontSize: fontSize.base,
    fontWeight: "600",
  },
  permissionBox: {
    backgroundColor: colors.bgMuted,
    padding: spacing[3],
    borderRadius: radius.md,
    gap: spacing[2],
  },
  permissionTitle: {
    color: colors.text,
    fontSize: fontSize.base,
    fontWeight: "600",
  },
  permissionText: {
    color: colors.mutedText,
    fontSize: fontSize.sm,
  },
  permissionButton: {
    paddingVertical: spacing[2],
    alignItems: "center",
    borderRadius: radius.md,
    backgroundColor: colors.brandRed,
  },
  permissionButtonText: {
    color: colors.bg,
    fontSize: fontSize.sm,
    fontWeight: "600",
  },
});
