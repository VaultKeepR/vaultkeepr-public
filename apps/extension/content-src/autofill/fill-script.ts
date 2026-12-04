












import type { AutofillField } from "./field-model";



export type FillActionType = "focus" | "fill" | "blur" | "click" | "wait" | "submit";

export interface FillAction {
  type: FillActionType;

  el?: HTMLElement;

  value?: string;

  delayMs?: number;
}

export interface FillScriptOptions {

  autoSubmit?: boolean;

  interActionDelayMs?: number;

  preSubmitDelayMs?: number;
}
















export function buildFillScript(
fields: AutofillField[],
credentials: Record<string, string>,
options: FillScriptOptions = {})
: FillAction[] {
  const actions: FillAction[] = [];
  const interDelay = options.interActionDelayMs ?? 50;


  const usernameFields = fields.filter(
    (f) => f.type === "username" || f.type === "email"
  );
  const currentPw = fields.filter((f) => f.type === "password-current");
  const newPw = fields.filter((f) => f.type === "password-new");
  const confirmPw = fields.filter((f) => f.type === "password-confirm");


  for (const f of usernameFields) {
    const val = credentials["username"] || credentials["email"];
    if (val && f.el instanceof HTMLInputElement) {
      actions.push({ type: "focus", el: f.el });
      actions.push({ type: "wait", delayMs: interDelay });
      actions.push({ type: "fill", el: f.el, value: val });
      actions.push({ type: "wait", delayMs: interDelay });
      actions.push({ type: "blur", el: f.el });
      actions.push({ type: "wait", delayMs: interDelay });
    }
  }


  for (const f of currentPw) {
    const val = credentials["oldPassword"] || credentials["password"];
    if (val && f.el instanceof HTMLInputElement) {
      actions.push({ type: "focus", el: f.el });
      actions.push({ type: "wait", delayMs: interDelay });
      actions.push({ type: "fill", el: f.el, value: val });
      actions.push({ type: "wait", delayMs: interDelay });
      actions.push({ type: "blur", el: f.el });
      actions.push({ type: "wait", delayMs: interDelay });
    }
  }


  for (const f of newPw) {
    const val = credentials["newPassword"];
    if (val && f.el instanceof HTMLInputElement) {
      actions.push({ type: "focus", el: f.el });
      actions.push({ type: "wait", delayMs: interDelay });
      actions.push({ type: "fill", el: f.el, value: val });
      actions.push({ type: "wait", delayMs: interDelay });
      actions.push({ type: "blur", el: f.el });
      actions.push({ type: "wait", delayMs: interDelay });
    }
  }


  for (const f of confirmPw) {
    const val = credentials["newPassword"] || credentials["password"];
    if (val && f.el instanceof HTMLInputElement) {
      actions.push({ type: "focus", el: f.el });
      actions.push({ type: "wait", delayMs: interDelay });
      actions.push({ type: "fill", el: f.el, value: val });
      actions.push({ type: "wait", delayMs: interDelay });
      actions.push({ type: "blur", el: f.el });
      actions.push({ type: "wait", delayMs: interDelay });
    }
  }


  if (options.autoSubmit) {

    const primaryField = usernameFields[0] || currentPw[0] || newPw[0];
    if (primaryField) {
      const form = primaryField.el.closest("form");
      if (form) {
        const submitBtn = form.querySelector<HTMLElement>(
          'button[type="submit"], input[type="submit"], button:not([type])'
        );
        if (submitBtn) {
          const preDelay = options.preSubmitDelayMs ?? 300;
          actions.push({ type: "wait", delayMs: preDelay });
          actions.push({ type: "click", el: submitBtn });
        }
      }
    }
  }

  return actions;
}



import { simulateUserFill } from "../fill-handler";





export async function executeFillScript(actions: FillAction[]): Promise<boolean> {
  let allFilled = true;

  for (const action of actions) {
    switch (action.type) {
      case "focus":{
          try {
            action.el?.focus();
          } catch (_) {}
          break;
        }
      case "fill":{
          if (action.el && action.value !== undefined) {
            try {
              const result = await simulateUserFill(
                action.el as HTMLInputElement,
                action.value
              );
              if (!result.ok) allFilled = false;
            } catch (_) {
              allFilled = false;
            }
          }
          break;
        }
      case "blur":{
          try {
            if (action.el) {
              action.el.dispatchEvent(new Event("blur", { bubbles: true }));
            }
          } catch (_) {}
          break;
        }
      case "click":{
          try {
            (action.el as HTMLElement)?.click();
          } catch (_) {}
          break;
        }
      case "wait":{
          if (action.delayMs && action.delayMs > 0) {
            await new Promise((r) => setTimeout(r, action.delayMs));
          }
          break;
        }
      case "submit":{
          try {
            const form = action.el?.closest("form");
            if (form) {
              form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
            }
          } catch (_) {}
          break;
        }
    }
  }

  return allFilled;
}





export async function fillWithScript(
fields: AutofillField[],
credentials: Record<string, string>,
options: FillScriptOptions = {})
: Promise<boolean> {
  const script = buildFillScript(fields, credentials, options);
  return executeFillScript(script);
}