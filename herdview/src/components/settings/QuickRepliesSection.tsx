/*
 * Settings → Quick replies (§13.5, new in round 4): the reply templates offered by the chat dock and
 * decision cards. Same list as the dock's own editor (`s7.quickReplies` through `s7-prefs.ts`), so a
 * change here shows up there at once; `cleanQuickReplies` trims, de-duplicates and caps it.
 */
import { SettingsSection, TagField, toast } from "@/components/kit";
import { DEFAULT_QUICK_REPLIES, QUICK_REPLIES_PREF, QUICK_REPLY_LIMIT, cleanQuickReplies, writeQuickReplies } from "@/lib/client/s7-prefs";
import { useT } from "@/lib/i18n";
import { usePrefState, useSaved } from "./shared";

export function QuickRepliesSection() {
  const { t } = useT();
  const saved = useSaved();
  const [stored] = usePrefState<string[]>(QUICK_REPLIES_PREF, [...DEFAULT_QUICK_REPLIES]);
  const replies = cleanQuickReplies(stored);

  const change = (next: string[]) => {
    const clean = cleanQuickReplies(next);
    if (clean.length < next.length) toast({ tone: "warning", message: t("set4.replies.trimmed") });
    writeQuickReplies(clean);
    saved("set4.section.replies");
  };

  return (
    <SettingsSection
      title={t("set4.section.replies")}
      description={t("set4.replies.hint", { n: QUICK_REPLY_LIMIT })}
      action={(
        <button type="button" className="hv-set4-link" data-testid="set4-replies-reset"
          onClick={() => { writeQuickReplies(DEFAULT_QUICK_REPLIES); toast({ tone: "ok", message: t("set4.replies.resetDone") }); }}>
          {t("data.reset")}
        </button>
      )}
      testId="set4-replies"
    >
      <TagField
        label={t("set4.replies.label")}
        value={replies}
        onChange={change}
        max={QUICK_REPLY_LIMIT}
        placeholder={t("set4.replies.placeholder")}
        hint={t("set4.replies.count", { n: replies.length, max: QUICK_REPLY_LIMIT })}
        testId="set4-replies-field"
      />
    </SettingsSection>
  );
}
