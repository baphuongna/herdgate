import { setLang, type LangPref, type Translator } from "../../lib/i18n.ts";

/**
 * O8-3c: the language toggle's work. The strings load first (`setLang`); a chunk that cannot be fetched changes nothing —
 * and the person who just picked the language is told, in the language still in effect, instead of seeing nothing happen.
 */
export async function switchLang(pref: LangPref, t: Translator["t"], say: (message: string) => void, switch_: (pref: LangPref) => Promise<boolean> = setLang): Promise<boolean>
{
  const ok = await switch_(pref);
  if (!ok) say(t("lang.loadFailed"));
  return ok;
}
