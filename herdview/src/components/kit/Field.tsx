/*
 * Kit recipe — Field: the form controls a dialog body composes (blueprint §6.1 #7: the Dialog
 * ladder's fields). Free bases: `form-field` (the label/hint/error frame that wires
 * aria-describedby for any control), `text-field`, `select`, `checkbox`. Screens take these
 * wrapped exports; the vendor primitives are imported only here, like every kit recipe.
 * No domain logic, no session state: labels, hints and errors come from the caller.
 */
import type { ReactElement, ReactNode } from "react";
import { FormField, type FormFieldControlProps } from "@confluence/components/form-field/index";
import "@confluence/components/form-field/index.css";
import { TextField as FreeTextField, type TextFieldProps } from "@confluence/components/text-field/index";
import "@confluence/components/text-field/index.css";
import { Select as FreeSelect, type SelectOption, type SelectProps } from "@confluence/components/select/index";
import "@confluence/components/select/index.css";
import { Checkbox as FreeCheckbox, type CheckboxProps } from "@confluence/components/checkbox/index";
import "@confluence/components/checkbox/index.css";

export type { SelectOption, FormFieldControlProps };

/** The labelled frame around any control: label above, hint or error under, wired for AT. */
export function Field({ label, hint, error, optional, disabled, children, testId }: {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  optional?: boolean;
  disabled?: boolean;
  children: ReactElement | ((control: FormFieldControlProps) => ReactNode);
  testId?: string;
}) {
  return (
    <FormField label={label} hint={hint} error={error} optional={optional} disabled={disabled} {...(testId != null ? { "data-testid": testId } : {})}>
      {children}
    </FormField>
  );
}

export type KitTextFieldProps = Omit<TextFieldProps, "size"> & { testId?: string };

/** A one-line text field; the vendor wires the label, hint and error with aria-describedby. */
export function TextField({ testId, ...rest }: KitTextFieldProps) {
  return <FreeTextField size="sm" {...rest} {...(testId != null ? { "data-testid": testId } : {})} />;
}

export type KitSelectProps = Omit<SelectProps, "size"> & { testId?: string };

/** A pick-one list that opens under the field; not a native <select>, so it sheets and scrolls. */
export function Select({ testId, ...rest }: KitSelectProps) {
  return <FreeSelect size="sm" {...rest} {...(testId != null ? { "data-testid": testId } : {})} />;
}

export type KitCheckboxProps = Omit<CheckboxProps, "variant"> & { testId?: string; variant?: CheckboxProps["variant"] };

/** A single yes/no option with its label and quiet description on the second line. */
export function Checkbox({ testId, variant, ...rest }: KitCheckboxProps) {
  return <FreeCheckbox variant={variant} {...rest} {...(testId != null ? { "data-testid": testId } : {})} />;
}
