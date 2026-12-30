import { useCallback, useEffect, useState } from "react";

/** AETHER's voice: the phone's or computer's own speech, low and slow. Voices that work over the internet are left out, so nothing is sent away. */
export function useSpeech() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [on, setOn] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => {
    const s = globalThis.speechSynthesis;
    if (!s) return;
    const read = () => setVoices(s.getVoices().filter((v) => v.localService && /^(en|bn)/i.test(v.lang)));
    read();
    s.addEventListener?.("voiceschanged", read);
    return () => { s.removeEventListener?.("voiceschanged", read); s.cancel(); };
  }, []);
  const stop = useCallback(() => { globalThis.speechSynthesis?.cancel(); setSpeaking(false); }, []);
  const say = useCallback((text: string, lang: string) => {
    const voice = voices.filter((v) => v.lang.toLowerCase().startsWith(lang)).sort((a, b) => Number(/male|daniel|george|david|rishi/i.test(b.name)) - Number(/male|daniel|george|david|rishi/i.test(a.name)))[0];
    if (!voice) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    Object.assign(u, { voice, lang: voice.lang, pitch: 0.35, rate: 0.88 });
    u.onstart = () => setSpeaking(true);
    u.onend = u.onerror = () => setSpeaking(false);
    speechSynthesis.speak(u);
  }, [voices]);
  return { can: voices.length > 0, on, speaking, say, stop, toggle: () => setOn((v) => { if (v) stop(); return !v; }) };
}
