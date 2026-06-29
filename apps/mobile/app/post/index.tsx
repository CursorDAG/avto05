import { useRouter } from "expo-router";
import { useState } from "react";
import { TextInput, View } from "react-native";

import { t } from "../../lib/i18n";
import { postDraft, usePostDraft } from "../../lib/state/postDraft";

import { PostStepLayout, formStyles } from "./_layout-step";

const TOTAL_STEPS = 5;

export default function PostBasicsScreen() {
  const router = useRouter();
  const draft = usePostDraft((s) => ({
    brandId: s.brandId,
    brandName: s.brandName,
    modelId: s.modelId,
    modelName: s.modelName,
    year: s.year,
  }));

  const [yearInput, setYearInput] = useState<string>(draft.year ? String(draft.year) : "");
  const [yearError, setYearError] = useState<string | null>(null);

  const valid = !!draft.brandName && !!draft.modelName && !!draft.year;

  function onNext() {
    const yearNumber = Number(yearInput);
    if (!Number.isInteger(yearNumber) || yearNumber < 1900 || yearNumber > 2100) {
      setYearError(t.post.basics.yearError);
      return;
    }
    postDraft.setBasics({ year: yearNumber });
    router.push("/post/details");
  }

  return (
    <PostStepLayout
      step={1}
      total={TOTAL_STEPS}
      title={t.post.basics.title}
      onNext={onNext}
      nextDisabled={!valid && !(draft.brandName && draft.modelName && yearInput)}
      nextTestID="post-basics-next"
    >
      <View>
        <TextInput
          style={formStyles.input}
          placeholder={t.post.basics.brandPlaceholder}
          value={draft.brandName ?? ""}
          onChangeText={(text) =>
            postDraft.setBasics({ brandName: text, brandId: text ? slug(text) : undefined })
          }
          testID="post-brand-input"
        />
      </View>
      <View>
        <TextInput
          style={formStyles.input}
          placeholder={t.post.basics.modelPlaceholder}
          value={draft.modelName ?? ""}
          onChangeText={(text) =>
            postDraft.setBasics({ modelName: text, modelId: text ? slug(text) : undefined })
          }
          testID="post-model-input"
        />
      </View>
      <View>
        <TextInput
          style={formStyles.input}
          placeholder={t.post.basics.yearPlaceholder}
          value={yearInput}
          onChangeText={(text) => {
            setYearError(null);
            setYearInput(text.replace(/[^0-9]/g, ""));
          }}
          keyboardType="number-pad"
          maxLength={4}
          testID="post-year-input"
        />
        {yearError ? <View testID="post-year-error">{}</View> : null}
      </View>
    </PostStepLayout>
  );
}

function slug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-zа-яё0-9]+/giu, "-")
    .replace(/^-+|-+$/g, "");
}
