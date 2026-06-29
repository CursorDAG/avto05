import { useRouter } from "expo-router";
import { Switch, TextInput, View } from "react-native";

import { t } from "../../lib/i18n";
import { postDraft, usePostDraft } from "../../lib/state/postDraft";

import { PostStepLayout, formStyles } from "./_layout-step";

const TOTAL_STEPS = 5;

export default function PostDescriptionScreen() {
  const router = useRouter();
  const draft = usePostDraft((s) => ({
    title: s.title,
    description: s.description,
    price: s.price,
    isNegotiable: s.isNegotiable,
    isExchange: s.isExchange,
    contactPhone: s.contactPhone,
  }));

  const valid =
    !!draft.title && draft.title.length >= 8 &&
    !!draft.description && draft.description.length >= 20 &&
    typeof draft.price === "number" && draft.price > 0;

  return (
    <PostStepLayout
      step={4}
      total={TOTAL_STEPS}
      title={t.post.description.title}
      onBack={() => router.back()}
      onNext={() => router.push("/post/preview")}
      nextDisabled={!valid}
      nextTestID="post-description-next"
    >
      <View>
        <TextInput
          style={formStyles.input}
          placeholder={t.post.description.titlePlaceholder}
          value={draft.title ?? ""}
          onChangeText={(text) => postDraft.setDescription({ title: text })}
          maxLength={120}
          testID="post-title-input"
        />
      </View>
      <View>
        <TextInput
          style={[formStyles.input, { minHeight: 120, textAlignVertical: "top" }]}
          placeholder={t.post.description.descriptionPlaceholder}
          value={draft.description ?? ""}
          onChangeText={(text) => postDraft.setDescription({ description: text })}
          multiline
          maxLength={8000}
          testID="post-description-input"
        />
      </View>
      <View>
        <TextInput
          style={formStyles.input}
          placeholder={t.post.description.pricePlaceholder}
          value={draft.price !== undefined ? String(draft.price) : ""}
          onChangeText={(text) => {
            const num = Number(text.replace(/[^0-9]/g, ""));
            postDraft.setDescription({ price: Number.isFinite(num) && num > 0 ? num : undefined });
          }}
          keyboardType="number-pad"
          testID="post-price-input"
        />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Switch
          value={!!draft.isNegotiable}
          onValueChange={(v) => postDraft.setDescription({ isNegotiable: v })}
          testID="post-negotiable-switch"
        />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Switch
          value={!!draft.isExchange}
          onValueChange={(v) => postDraft.setDescription({ isExchange: v })}
          testID="post-exchange-switch"
        />
      </View>
      <View>
        <TextInput
          style={formStyles.input}
          placeholder={t.post.description.contactPhonePlaceholder}
          value={draft.contactPhone ?? ""}
          onChangeText={(text) => postDraft.setDescription({ contactPhone: text })}
          keyboardType="phone-pad"
          testID="post-contact-phone-input"
        />
      </View>
    </PostStepLayout>
  );
}
