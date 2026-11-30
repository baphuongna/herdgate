/* Adapted from Affect UI (components/form-field-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { cloneElement, isValidElement, useId, type ComponentPropsWithRef, type ReactElement, type ReactNode } from "react";

/*
 * Form Field – a single self-contained file, clean style.
 * The frame around any control: a label, a required mark or "Optional", a quiet hint, an error that takes the hint's
 * place and a slot for a count. It hands the control its id, aria-describedby, aria-invalid and aria-required, so a
 * plain <input>, a <select>, a textarea or your own control is wired up without extra code.
 */

/** What the field hands its control – spread it onto the element that takes focus */
export type FormFieldControlProps = {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
  /** The label's id – for controls a <label> can't name, like a radio group: pass it as aria-labelledby */
  labelId: string;
  disabled?: boolean;
};

export type FormFieldProps = Omit<ComponentPropsWithRef<"div">, "children"> & {
  /** Shown above the control and tied to it */
  label?: ReactNode;
  /** A quiet line under the control – the error takes its place while there is one */
  hint?: ReactNode;
  /** Marks the control invalid and shows this under it, in place of the hint; true marks it without a message */
  error?: ReactNode;
  /** A small mark after the label, and aria-required on the control */
  required?: boolean;
  /** "Optional" next to the label – for forms where most fields are required */
  optional?: boolean;
  /** Under the control at the end, e.g. "12/40" – read out with the hint */
  counter?: ReactNode;
  /** Dims the field and disables the control */
  disabled?: boolean;
  /** The control's id – it keeps its own id if it has one, otherwise one is made up */
  htmlFor?: string;
  /** One control element – it gets the ids and aria attributes – or a function that spreads them where they belong */
  children: ReactElement | ((control: FormFieldControlProps) => ReactNode);
};

export function FormField({
  label,
  hint,
  error,
  required = false,
  optional = false,
  counter,
  disabled = false,
  htmlFor,
  className,
  children,
  ...rest
}: FormFieldProps) {
  const autoId = useId();
  const child = typeof children === "function" ? null : isValidElement<Record<string, unknown>>(children) ? children : null;
  const childProps = (child?.props ?? {}) as Record<string, unknown>;

  const controlId = (typeof childProps.id === "string" && childProps.id) || htmlFor || `${autoId}-control`;
  const labelId = `${autoId}-label`;
  const messageId = `${autoId}-message`;
  const counterId = `${autoId}-count`;

  const invalid = Boolean(error);
  // Only text or elements count – error={true} marks the control invalid without leaving an empty line
  const message = shows(error) ? error : shows(hint) ? hint : null;
  const hasCounter = shows(counter);
  const describedBy =
    [typeof childProps["aria-describedby"] === "string" ? childProps["aria-describedby"] : null, message ? messageId : null, hasCounter ? counterId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  const control: FormFieldControlProps = {
    id: controlId,
    "aria-describedby": describedBy,
    "aria-invalid": invalid || undefined,
    "aria-required": required || undefined,
    labelId,
    disabled: disabled || undefined,
  };

  let body: ReactNode = null;
  if (typeof children === "function") body = children(control);
  else if (child) {
    const tag = typeof child.type === "string" ? child.type : null;
    const native = tag !== null && NATIVE.includes(tag);
    const named = childProps["aria-label"] != null || childProps["aria-labelledby"] != null;
    body = cloneElement(child, {
      id: controlId,
      "aria-describedby": describedBy,
      "aria-invalid": invalid || childProps["aria-invalid"] || undefined,
      "aria-required": required || childProps["aria-required"] || undefined,
      // A native control also gets required, so the browser checks it on submit
      ...(native && required ? { required: true } : null),
      // A <div role="radiogroup"> and the like can't be named by a <label> – point at it instead
      ...(tag !== null && !native && !named && label != null ? { "aria-labelledby": labelId } : null),
      ...(disabled ? { disabled: true } : null),
    });
  }

  return (
    <div
      {...rest}
      className={["ui-fldc", className].filter(Boolean).join(" ")}
      data-invalid={invalid || undefined}
      data-disabled={disabled || undefined}
    >
      {label != null && (
        <div className="ui-fldc__head">
          <label className="ui-fldc__label" id={labelId} htmlFor={controlId}>
            {label}
            {required && (
              <span className="ui-fldc__required" aria-hidden="true">
                *
              </span>
            )}
          </label>
          {optional && !required && <span className="ui-fldc__optional">Optional</span>}
        </div>
      )}
      {body}
      {(message || hasCounter) && (
        <div className="ui-fldc__foot">
          {/* The error swaps in where the hint was, so the form below doesn't move */}
          <p className="ui-fldc__message" id={messageId} key={shows(error) ? "error" : "hint"} dir="auto" aria-live={shows(error) ? "polite" : undefined}>
            {message}
          </p>
          {hasCounter && (
            <span className="ui-fldc__count" id={counterId}>
              {counter}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** Elements a <label for> names and that take required */
const NATIVE = ["input", "select", "textarea"];
/** Text or an element – not true, false, null or an empty string */
const shows = (v: ReactNode) => v != null && typeof v !== "boolean" && v !== "";
