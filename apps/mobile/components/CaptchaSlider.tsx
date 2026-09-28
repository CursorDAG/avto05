import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
} from "react-native";

import { ApiError } from "../lib/api";
import { authApi, type CaptchaChallengeDto } from "../lib/api/auth";
import { t } from "../lib/i18n";
import { colors, fontSize, radius, spacing } from "../lib/theme";

export type CaptchaSliderProps = {
  onToken: (token: string) => void;
  resetKey?: number;
};

type Phase = "loading" | "ready" | "checking" | "valid" | "invalid" | "locked" | "failed";

const THUMB = 44;
const INVALID_PAUSE_MS = 900;
// Экранный диктор двигает ползунок жестами без «отпускания», поэтому позицию
// отправляем на проверку, когда её перестали менять.
const SETTLE_MS = 1200;
// Шаг меньше двойного допуска сервера (±5 px): иначе нужную позицию можно перешагнуть.
const A11Y_STEP = 8;
const ANNOUNCED = new Set<Phase>(["valid", "invalid", "locked", "failed"]);

function bodyField(error: ApiError, key: string): unknown {
  const body = error.body;
  return typeof body === "object" && body !== null && key in body
    ? (body as Record<string, unknown>)[key]
    : undefined;
}

function retryAfterOf(error: ApiError): number {
  const seconds = Number(bodyField(error, "retryAfter"));
  return seconds > 0 ? Math.ceil(seconds) : 30;
}

function statusText(phase: Phase, dragging: boolean, position: number, lockLeft: number): string {
  const s = t.auth.captcha;
  switch (phase) {
    case "loading":
      return s.loading;
    case "ready":
      if (dragging) return s.dragging;
      return position > 0 ? s.settling : s.idle;
    case "checking":
      return s.checking;
    case "valid":
      return s.valid;
    case "invalid":
      return s.invalid;
    case "locked":
      return s.locked(lockLeft);
    case "failed":
      return s.failed;
  }
}

export function CaptchaSlider({ onToken, resetKey = 0 }: CaptchaSliderProps) {
  const [phase, setPhaseState] = useState<Phase>("loading");
  const [challenge, setChallengeState] = useState<CaptchaChallengeDto | null>(null);
  const [position, setPosition] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [lockLeft, setLockLeft] = useState(0);
  const [passTtl, setPassTtl] = useState(0);
  const [round, setRound] = useState(0);
  const [trackWidth, setTrackWidth] = useState(0);
  const [stageWidth, setStageWidth] = useState(0);

  const phaseRef = useRef<Phase>("loading");
  const challengeRef = useRef<CaptchaChallengeDto | null>(null);
  const positionRef = useRef(0);
  const trackWidthRef = useRef(0);
  const dragStart = useRef(0);
  const lockLeftRef = useRef(0);
  const settleRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onTokenRef = useRef(onToken);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    lockLeftRef.current = lockLeft;
  }, [lockLeft]);

  useEffect(() => () => clearTimeout(settleRef.current), []);

  const setPhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const setChallenge = useCallback((next: CaptchaChallengeDto | null) => {
    challengeRef.current = next;
    setChallengeState(next);
  }, []);

  const place = useCallback((next: number) => {
    positionRef.current = next;
    setPosition(next);
  }, []);

  const lock = useCallback(
    (seconds: number) => {
      setLockLeft(seconds);
      setPhase("locked");
    },
    [setPhase],
  );

  const reload = useCallback(() => setRound((value) => value + 1), []);

  useEffect(() => {
    let cancelled = false;
    clearTimeout(settleRef.current);
    setChallenge(null);
    place(0);
    setDragging(false);
    setPhase("loading");
    onTokenRef.current("");
    authApi
      .captcha()
      .then((next) => {
        if (cancelled) return;
        setChallenge(next);
        setPhase("ready");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 429) lock(retryAfterOf(error));
        else setPhase("failed");
      });
    return () => {
      cancelled = true;
    };
  }, [resetKey, round, place, lock, setChallenge, setPhase]);

  useEffect(() => {
    if (phase === "locked") {
      if (lockLeft <= 0) {
        reload();
        return undefined;
      }
      const tick = setTimeout(() => setLockLeft((value) => value - 1), 1000);
      return () => clearTimeout(tick);
    }
    // Картинка и пропуск живут на сервере ограниченное время: обновляем их заранее,
    // чтобы форма не отправила протухший токен.
    let delay = 0;
    if (phase === "ready" && challenge) delay = challenge.expiresIn * 1000;
    else if (phase === "valid" && passTtl > 0) delay = passTtl * 1000;
    else if (phase === "invalid") delay = INVALID_PAUSE_MS;
    if (delay === 0) return undefined;
    const timer = setTimeout(reload, delay);
    return () => clearTimeout(timer);
  }, [phase, challenge, passTtl, lockLeft, reload]);

  useEffect(() => {
    // Объявляем только смену состояния: live-регион зачитывал бы отсчёт каждую секунду.
    if (ANNOUNCED.has(phase)) {
      AccessibilityInfo.announceForAccessibility(statusText(phase, false, 0, lockLeftRef.current));
    }
  }, [phase]);

  const commit = useCallback(async () => {
    clearTimeout(settleRef.current);
    const current = challengeRef.current;
    const x = positionRef.current;
    if (!current || phaseRef.current !== "ready" || x <= 0) return;
    setPhase("checking");
    try {
      const pass = await authApi.verifyCaptcha({ id: current.id, x });
      if (challengeRef.current !== current) return;
      setPassTtl(pass.expiresIn);
      setPhase("valid");
      onTokenRef.current(pass.token);
    } catch (error: unknown) {
      if (challengeRef.current !== current) return;
      if (!(error instanceof ApiError) || error.status >= 500) setPhase("failed");
      else if (error.status === 429) lock(retryAfterOf(error));
      else if (bodyField(error, "code") === "captcha_expired") reload();
      else setPhase("invalid");
    }
  }, [lock, reload, setPhase]);

  const move = useCallback(
    (dx: number) => {
      const current = challengeRef.current;
      const travel = trackWidthRef.current - THUMB;
      if (!current || travel <= 0) return;
      const max = current.width - current.pieceWidth;
      const next = Math.round(dragStart.current + (dx * max) / travel);
      place(Math.min(max, Math.max(0, next)));
    },
    [place],
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => phaseRef.current === "ready",
        // Иначе прокрутка экрана может перехватить горизонтальный жест.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          clearTimeout(settleRef.current);
          dragStart.current = positionRef.current;
          setDragging(true);
        },
        onPanResponderMove: (_event, gesture) => move(gesture.dx),
        onPanResponderRelease: (_event, gesture) => {
          move(gesture.dx);
          setDragging(false);
          void commit();
        },
        onPanResponderTerminate: () => {
          setDragging(false);
          place(dragStart.current);
        },
      }),
    [commit, move, place],
  );

  const onAccessibilityAction = useCallback(
    (event: AccessibilityActionEvent) => {
      const current = challengeRef.current;
      if (!current || phaseRef.current !== "ready") return;
      const action = event.nativeEvent.actionName;
      if (action === "activate") {
        void commit();
        return;
      }
      if (action !== "increment" && action !== "decrement") return;
      const max = current.width - current.pieceWidth;
      const delta = action === "increment" ? A11Y_STEP : -A11Y_STEP;
      place(Math.min(max, Math.max(0, positionRef.current + delta)));
      clearTimeout(settleRef.current);
      settleRef.current = setTimeout(() => void commit(), SETTLE_MS);
    },
    [commit, place],
  );

  const onTrackLayout = useCallback((event: LayoutChangeEvent) => {
    trackWidthRef.current = event.nativeEvent.layout.width;
    setTrackWidth(event.nativeEvent.layout.width);
  }, []);

  const onStageLayout = useCallback((event: LayoutChangeEvent) => {
    setStageWidth(event.nativeEvent.layout.width);
  }, []);

  const max = challenge ? challenge.width - challenge.pieceWidth : 0;
  const travel = Math.max(0, trackWidth - THUMB);
  const scale = challenge ? stageWidth / challenge.width : 0;
  const percent = max > 0 ? Math.round((position / max) * 100) : 0;
  const busy = phase === "loading" || phase === "checking";
  const errored = phase === "invalid" || phase === "locked" || phase === "failed";

  return (
    <View style={styles.container} testID="captcha-slider">
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>{t.auth.captcha.title}</Text>
          <Text style={styles.hint}>{t.auth.captcha.hint}</Text>
        </View>
        <Pressable
          style={[styles.refresh, phase === "locked" && styles.dimmed]}
          onPress={reload}
          disabled={phase === "locked"}
          accessibilityRole="button"
          accessibilityLabel={t.auth.captcha.refresh}
          testID="captcha-slider-refresh"
        >
          <Text style={styles.refreshIcon}>↻</Text>
        </Pressable>
      </View>

      <View
        style={[styles.stage, challenge && { aspectRatio: challenge.width / challenge.height }]}
        onLayout={onStageLayout}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {challenge ? (
          <>
            <Image source={{ uri: challenge.background }} style={StyleSheet.absoluteFill} />
            <Image
              source={{ uri: challenge.piece }}
              style={[
                styles.piece,
                { left: position * scale, width: challenge.pieceWidth * scale },
              ]}
            />
          </>
        ) : null}
        {busy ? (
          <ActivityIndicator style={StyleSheet.absoluteFill} color={colors.brandRed} />
        ) : null}
      </View>

      <View
        style={[styles.track, (busy || phase === "locked" || phase === "failed") && styles.dimmed]}
        {...panResponder.panHandlers}
        onLayout={onTrackLayout}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t.auth.captcha.sliderLabel}
        accessibilityValue={{ min: 0, max: 100, now: percent, text: `${percent}%` }}
        accessibilityState={{ disabled: phase !== "ready" }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }, { name: "activate" }]}
        onAccessibilityAction={onAccessibilityAction}
        testID="captcha-slider-track"
      >
        <View
          style={[
            styles.thumb,
            { left: max > 0 ? (position / max) * travel : 0 },
            phase === "valid" && styles.thumbValid,
            errored && styles.thumbError,
          ]}
        >
          <Text style={styles.thumbIcon}>{phase === "valid" ? "✓" : "→"}</Text>
        </View>
      </View>

      <Text
        style={[
          styles.status,
          phase === "valid" && styles.statusValid,
          errored && styles.statusError,
        ]}
        testID="captcha-slider-status"
      >
        {statusText(phase, dragging, position, lockLeft)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[3],
    padding: spacing[3],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.bg,
  },
  header: { flexDirection: "row", alignItems: "flex-start", gap: spacing[3] },
  headerText: { flex: 1, gap: spacing[1] },
  title: { fontSize: fontSize.sm, fontWeight: "600", color: colors.text },
  hint: { fontSize: fontSize.xs, color: colors.mutedText },
  refresh: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bgMuted,
  },
  refreshIcon: { fontSize: fontSize.lg, color: colors.text },
  stage: {
    aspectRatio: 2,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.bgMuted,
  },
  piece: { position: "absolute", top: 0, bottom: 0 },
  track: { height: THUMB, borderRadius: radius.full, backgroundColor: colors.bgMuted },
  thumb: {
    position: "absolute",
    top: 0,
    width: THUMB,
    height: THUMB,
    borderRadius: radius.full,
    backgroundColor: colors.brandRed,
    alignItems: "center",
    justifyContent: "center",
  },
  thumbValid: { backgroundColor: colors.success },
  thumbError: { backgroundColor: colors.danger },
  thumbIcon: { color: colors.bg, fontSize: fontSize.lg, fontWeight: "700" },
  dimmed: { opacity: 0.55 },
  status: { fontSize: fontSize.sm, color: colors.mutedText },
  statusValid: { color: colors.text, fontWeight: "600" },
  statusError: { color: colors.danger },
});
