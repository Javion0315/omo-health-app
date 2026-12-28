import { onBeforeUnmount, type Ref } from "vue";
export function useDictation(
  en: Readonly<Ref<boolean>>,
  t: (a: string, b: string) => string,
  msg: Ref<string>,
  accept: (text: string) => void,
) {
  type Recognition = {
    processLocally: boolean;
    lang: string;
    start: () => void;
    abort: () => void;
    onresult: (e: { results: { transcript: string }[][] }) => void;
    onerror: () => void;
    onend: () => void;
  };
  type Engine = {
    new (): Recognition;
    available: (options: {
      langs: string[];
      processLocally: true;
    }) => Promise<string>;
  };
  let active: Recognition | undefined,
    seq = 0;
  function stop() {
    seq++;
    active?.abort();
    active = undefined;
  }
  async function voice() {
    stop();
    const n = seq;
    const win = window as Window & {
      SpeechRecognition?: Engine;
      webkitSpeechRecognition?: Engine;
    };
    const Engine = win.SpeechRecognition || win.webkitSpeechRecognition;
    const lang = en.value ? "en-US" : "zh-TW";
    const fail = () => {
      if (seq === n)
        msg.value = t(
          "裝置端語音無法使用，請改用文字。",
          "On-device speech unavailable. Type instead.",
        );
    };
    try {
      if (
        !Engine?.available ||
        (await Engine.available({ langs: [lang], processLocally: true })) !==
          "available"
      )
        return fail();
      if (n !== seq) return;
      const a = new Engine();
      if (!("processLocally" in a)) return fail();
      active = a;
      a.processLocally = true;
      a.lang = lang;
      a.onresult = (e) => {
        if (n === seq) {
          msg.value = "";
          accept(e.results[0]?.[0]?.transcript ?? "");
        }
      };
      a.onerror = fail;
      a.onend = () => {
        if (n === seq) {
          active = undefined;
          if (msg.value === listening) fail();
        }
      };
      const listening = t("請開始說話…", "Listening…");
      msg.value = listening;
      a.start();
    } catch {
      fail();
    }
  }

  onBeforeUnmount(stop);
  return { voice, stop };
}
