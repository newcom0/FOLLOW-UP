// Sign in: email (or phone) and password, like the web. The DEMO build also lists one account per job, signed in with
// one tap. The keyboard never covers the button (KeyboardAvoidingView), and "next" on the keyboard goes to the password.
import { useRef, useState, type ComponentRef } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ROLES } from "@/shared/lib/access";
import { BRAND } from "@/shared/lib/brand";
import type { User } from "@/shared/api/types";
import { ApiError } from "~/shared/api";
import { errorText } from "~/shared/api/error-text";
import { pickName, useFmt } from "~/shared/lib/i18n";
import { setSession } from "~/shared/lib/session";
import { useTheme } from "~/shared/lib/theme";
import { PrefsRow } from "~/shared/shell";
import { Avatar, Button, Field, Txt } from "~/shared/ui";
import { authApi } from "@/features/auth";

// The DEMO build's one-tap accounts, from the website's DEMO data (made once). Written out in full on purpose: a
// real build reads "false" === "true" here and drops the DEMO data.
const DEMO =
  process.env.EXPO_PUBLIC_USE_MOCK === "true"
    ? (() => {
        const m = require("@/mock/seed") as typeof import("@/mock/seed");
        return { accounts: m.demoAccounts(), password: m.DEMO_PASSWORD };
      })()
    : null;

interface Problem {
  message?: string;
  fields?: Record<string, string>;
}

export function LoginScreen() {
  const { c } = useTheme();
  const { tr, lang } = useFmt();
  const insets = useSafeAreaInsets();
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const pwRef = useRef<ComponentRef<typeof TextInput>>(null);

  async function signIn(identifier: string, password: string) {
    const fields = {
      ...(identifier.trim() ? {} : { identifier: tr("اكتب بريدك الإلكتروني.", "Enter your email.") }),
      ...(password ? {} : { password: tr("اكتب كلمة المرور.", "Enter your password.") }),
    };
    if (Object.keys(fields).length) return setProblem({ fields });
    setBusy(true);
    setProblem(null);
    try {
      // The root layout sees the new session and opens the projects screen.
      setSession(await authApi.login(identifier, password));
    } catch (e) {
      setProblem(e instanceof ApiError && e.errors ? { fields: e.errors, message: e.message } : { message: errorText(e, tr) });
      setBusy(false);
    }
  }

  return (
    // The page starts below the status bar, so scrolled text never slides under the clock.
    <KeyboardAvoidingView style={{ flex: 1, paddingTop: insets.top }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.page, { paddingTop: 12, paddingBottom: insets.bottom + 24 }]}
      >
        <PrefsRow />

        <View style={styles.hero}>
          <BoardMark />
          <Txt size={13} tone="muted">
            {tr(BRAND.ar, BRAND.en)}
          </Txt>
          <Txt size={26} weight="semibold">
            {tr("كل مشروع وكل مهمة،", "Every project and task,")}
            {"\n"}
            <Txt size={26} weight="semibold" tone="accent">
              {tr("في مكان واحد.", "in one place.")}
            </Txt>
          </Txt>
        </View>

        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>
          <View style={{ gap: 2 }}>
            <Txt size={20} weight="semibold">
              {tr("تسجيل الدخول", "Sign in")}
            </Txt>
            <Txt size={13} tone="muted">
              {tr("استخدم حسابك في الشركة.", "Use your company account.")}
            </Txt>
          </View>

          {problem?.message && !problem.fields ? (
            <View accessibilityLiveRegion="polite" style={[styles.alert, { backgroundColor: c.dangerSoft }]}>
              <Txt size={14} tone="danger">
                {problem.message}
              </Txt>
            </View>
          ) : null}

          <Field
            label={tr("البريد الإلكتروني", "Email")}
            ltr
            value={id}
            onChangeText={setId}
            error={problem?.fields?.identifier}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            textContentType="username"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => pwRef.current?.focus()}
          />
          <Field
            ref={pwRef}
            label={tr("كلمة المرور", "Password")}
            ltr
            value={pw}
            onChangeText={setPw}
            error={problem?.fields?.password}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={() => signIn(id, pw)}
          />
          <Button label={busy ? tr("جارٍ الدخول…", "Signing in…") : tr("دخول", "Sign in")} busy={busy} onPress={() => signIn(id, pw)} />
        </View>

        {DEMO && (
          <View style={{ gap: 10 }}>
            <Txt size={13} weight="medium" tone="muted">
              {tr("نسخة تجريبية: سجّل الدخول بأي وظيفة بضغطة واحدة", "Demo: sign in as any job with one tap")}
            </Txt>
            {DEMO.accounts.map((u) => (
              <DemoAccount key={u.id} user={u} lang={lang} disabled={busy} onPress={() => signIn(u.email, DEMO.password)} />
            ))}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function DemoAccount({ user, lang, disabled, onPress }: { user: User; lang: "ar" | "en"; disabled: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const role = ROLES[user.role];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.account, { backgroundColor: c.card, borderColor: pressed ? c.accent : c.line }]}
    >
      <Avatar user={user} size={34} />
      <View style={{ flex: 1 }}>
        <Txt size={14} weight="medium" numberOfLines={1}>
          {pickName(lang, user.name, user.name_en)}
        </Txt>
        <Txt size={12} tone="muted" numberOfLines={1}>
          {lang === "ar" ? role.ar : role.en}
        </Txt>
      </View>
    </Pressable>
  );
}

/** The logo «لوحة» (the board): three columns of cards, like the web's BrandMark, drawn with plain views. */
function BoardMark() {
  const { c } = useTheme();
  const col = (cards: number, color: string) => (
    <View style={{ gap: 3 }}>
      {Array.from({ length: cards }, (_, i) => (
        <View key={i} style={{ width: 12, height: 8, borderRadius: 2, backgroundColor: color }} />
      ))}
    </View>
  );
  return (
    <View style={[styles.mark, { backgroundColor: c.accentSoft }]} accessible={false}>
      {col(3, c.accent)}
      {col(2, c.lineStrong)}
      {col(1, c.faint)}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, gap: 22 },
  hero: { gap: 8, marginTop: 8 },
  card: { borderWidth: 1, borderRadius: 18, padding: 18, gap: 16 },
  alert: { borderRadius: 10, padding: 12 },
  account: { flexDirection: "row", alignItems: "center", gap: 12, height: 60, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12 },
  mark: { flexDirection: "row", gap: 4, padding: 10, borderRadius: 12, alignSelf: "flex-start" },
});
