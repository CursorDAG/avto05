import { useRouter } from "expo-router";
import { TextInput, View } from "react-native";

import { t } from "../../lib/i18n";
import { postDraft, usePostDraft } from "../../lib/state/postDraft";

import { PostStepLayout, formStyles } from "./_layout-step";

const TOTAL_STEPS = 5;

export default function PostDetailsScreen() {
  const router = useRouter();
  const draft = usePostDraft((s) => ({
    mileage: s.mileage,
    bodyType: s.bodyType,
    fuelType: s.fuelType,
    transmission: s.transmission,
    drive: s.drive,
    engineVolume: s.engineVolume,
    enginePower: s.enginePower,
    color: s.color,
    condition: s.condition,
  }));

  return (
    <PostStepLayout
      step={2}
      total={TOTAL_STEPS}
      title={t.post.details.title}
      onBack={() => router.back()}
      onNext={() => router.push("/post/photos")}
      nextTestID="post-details-next"
    >
      <View>
        <TextInput
          style={formStyles.input}
          placeholder={t.post.details.mileageLabel}
          value={draft.mileage !== undefined ? String(draft.mileage) : ""}
          onChangeText={(text) => {
            const num = Number(text.replace(/[^0-9]/g, ""));
            postDraft.setDetails({ mileage: Number.isFinite(num) ? num : undefined });
          }}
          keyboardType="number-pad"
          testID="post-mileage-input"
        />
      </View>
      <View>
        <TextInput
          style={formStyles.input}
          placeholder={t.post.details.bodyTypeLabel}
          value={draft.bodyType ?? ""}
          onChangeText={(text) => postDraft.setDetails({ bodyType: text || undefined })}
          testID="post-bodyType-input"
          autoCapitalize="characters"
        />
      </View>
      <View>
        <TextInput
          style={formStyles.input}
          placeholder={t.post.details.fuelTypeLabel}
          value={draft.fuelType ?? ""}
          onChangeText={(text) => postDraft.setDetails({ fuelType: text || undefined })}
          testID="post-fuelType-input"
          autoCapitalize="characters"
        />
      </View>
      <View>
        <TextInput
          style={formStyles.input}
          placeholder={t.post.details.transmissionLabel}
          value={draft.transmission ?? ""}
          onChangeText={(text) => postDraft.setDetails({ transmission: text || undefined })}
          testID="post-transmission-input"
          autoCapitalize="characters"
        />
      </View>
      <View>
        <TextInput
          style={formStyles.input}
          placeholder={t.post.details.driveLabel}
          value={draft.drive ?? ""}
          onChangeText={(text) => postDraft.setDetails({ drive: text || undefined })}
          testID="post-drive-input"
          autoCapitalize="characters"
        />
      </View>
      <View>
        <TextInput
          style={formStyles.input}
          placeholder={t.post.details.colorLabel}
          value={draft.color ?? ""}
          onChangeText={(text) => postDraft.setDetails({ color: text || undefined })}
          testID="post-color-input"
        />
      </View>
      <View>
        <TextInput
          style={formStyles.input}
          placeholder={t.post.details.conditionLabel}
          value={draft.condition ?? ""}
          onChangeText={(text) => postDraft.setDetails({ condition: text || undefined })}
          testID="post-condition-input"
          autoCapitalize="characters"
        />
      </View>
    </PostStepLayout>
  );
}
