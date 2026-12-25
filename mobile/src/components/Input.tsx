import { TextInput, type TextInputProps, View } from "react-native";
import { useColours } from "../lib/theme";
import { T } from "./Ui";

export function Input({ label, error, hint, style, ...rest }: TextInputProps & { label: string; error?: string; hint?: string }) {
  const c = useColours();
  return (
    <View style={{ gap: 5 }}>
      <T as="label">{label}</T>{hint ? <T as="small" tone="muted">{hint}</T> : null}
      <TextInput accessibilityLabel={label} accessibilityHint={error || hint} placeholderTextColor={c.muted} selectionColor={c.thread} {...rest}
        style={[{ minHeight: 50, borderWidth: 1.5, borderColor: error ? c.high : c.control, backgroundColor: c.sheet, borderRadius: 3, paddingHorizontal: 12, paddingVertical: 10, fontFamily: "Hind", fontSize: 17, color: c.ink }, rest.multiline ? { minHeight: 110, textAlignVertical: "top" } : null, style]} />
      {error ? <T tone="high" accessibilityRole="alert">{error}</T> : null}
    </View>
  );
}
