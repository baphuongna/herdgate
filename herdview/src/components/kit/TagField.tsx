/*
 * Kit recipe 16 — TagField: a short list of words or phrases (quick replies, filters). Free base:
 * `tag-input`. Tags are trimmed; empty ones and duplicates are rejected with a message.
 */
import { TagInput } from "@confluence/components/tag-input/index";
import "@confluence/components/tag-input/index.css";
import { useT } from "@/lib/i18n";

export type TagFieldProps = {
  label: string;
  value: readonly string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
  max?: number;
  hint?: string;
  testId?: string;
};

/** Why a tag cannot be added, or null when it can. */
export function tagProblem(tag: string, existing: readonly string[]): "empty" | "duplicate" | null {
  if (tag.length === 0) return "empty";
  return existing.includes(tag) ? "duplicate" : null;
}

export function TagField({ label, value, onChange, placeholder, max, hint, testId }: TagFieldProps) {
  const { t } = useT();
  return (
    <span className="hv-tag-field" data-testid={testId}>
      <TagInput
        label={label}
        hint={hint}
        value={[...value]}
        placeholder={placeholder}
        max={max}
        normalize={(tag) => tag.trim()}
        validate={(tag) => {
          const problem = tagProblem(tag, value);
          return problem == null ? true : t(problem === "empty" ? "kit.tags.empty" : "kit.tags.duplicate");
        }}
        onChange={onChange}
      />
    </span>
  );
}
