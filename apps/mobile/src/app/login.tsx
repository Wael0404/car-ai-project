import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLanguage } from "@/components/LanguageProvider";
import { Robot } from "@/components/Robot";
import { Button, Field, Txt } from "@/components/ui";
import { t as tr, getLang } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { space, useTheme } from "@/lib/theme";
import { GameBackground } from "@/components/game";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Login() {
  const t = useTheme();
  const { signIn } = useAuth();
  const { setLang } = useLanguage();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const message = (err: unknown) =>
    err instanceof ApiError ? err.message : tr("common.connectionError");

  async function sendCode() {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await api.requestCode(email.trim());
      if (step === "code") setNotice(tr("screens.login.codeResent", { email: email.trim() }));
      setStep("code");
    } catch (err) {
      setError(message(err));
    } finally {
      setLoading(false);
    }
  }

  async function verify() {
    setError(null);
    setLoading(true);
    try {
      await signIn(email.trim(), code);
      router.replace("/garage");
    } catch (err) {
      setError(message(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <GameBackground />
      <View style={{ flexDirection: "row", paddingHorizontal: space.lg }}>
        <Pressable
          onPress={() => setLang(getLang() === "ar" ? "fr" : "ar")}
          accessibilityRole="button"
          accessibilityLabel={tr("lang.title")}
          hitSlop={8}
          style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: space.sm }}
        >
          <Ionicons name="language-outline" size={18} color={t.primary} />
          <Txt tone="primary" variant="bodyStrong">
            {tr("lang.switchTo")}
          </Txt>
        </Pressable>
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: space.xl, gap: space.xl }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: "center", gap: space.lg }}>
            <View style={{ padding: space.lg, borderRadius: 999, backgroundColor: t.primarySoft }}>
              <Robot size={112} mood={step === "email" ? "wave" : "thinking"} />
            </View>
            <View style={{ gap: space.sm }}>
              <Txt variant="display" style={{ textAlign: "center" }}>
                {step === "email" ? tr("screens.login.welcomeTitle") : tr("screens.login.checkEmailTitle")}
              </Txt>
              <Txt tone="muted" style={{ textAlign: "center" }}>
                {step === "email"
                  ? tr("screens.login.emailIntro")
                  : tr("screens.login.codeIntro", { email: email.trim() })}
              </Txt>
            </View>
          </View>

          {step === "email" ? (
            <View style={{ gap: space.lg }}>
              <Field
                label={tr("screens.login.emailLabel")}
                icon="mail-outline"
                value={email}
                onChangeText={setEmail}
                placeholder={tr("screens.login.emailPlaceholder")}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="send"
                error={error}
                onSubmitEditing={() => EMAIL.test(email.trim()) && void sendCode()}
              />
              <Button label={tr("screens.login.sendCode")} icon="paper-plane-outline" onPress={sendCode} loading={loading} disabled={!EMAIL.test(email.trim())} />
            </View>
          ) : (
            <View style={{ gap: space.lg }}>
              <Field
                label={tr("screens.login.codeLabel")}
                icon="key-outline"
                value={code}
                onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
                placeholder="• • • • • •"
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                error={error}
                autoFocus
                style={{ letterSpacing: 10, fontSize: 22 }}
                onSubmitEditing={() => code.length === 6 && void verify()}
              />
              <Button label={tr("screens.login.signIn")} icon="log-in-outline" onPress={verify} loading={loading} disabled={code.length !== 6} />
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Pressable
                  accessibilityRole="button"
                  hitSlop={10}
                  onPress={() => {
                    setStep("email");
                    setCode("");
                    setError(null);
                    setNotice(null);
                  }}
                >
                  <Txt tone="primary" variant="bodyStrong">
                    {tr("screens.login.changeEmail")}
                  </Txt>
                </Pressable>
                <Pressable accessibilityRole="button" hitSlop={10} onPress={sendCode} disabled={loading}>
                  <Txt tone="primary" variant="bodyStrong">
                    {tr("screens.login.resendCode")}
                  </Txt>
                </Pressable>
              </View>
              {notice ? (
                <Txt tone="success" variant="caption" accessibilityLiveRegion="polite" style={{ textAlign: "center" }}>
                  {notice}
                </Txt>
              ) : null}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
