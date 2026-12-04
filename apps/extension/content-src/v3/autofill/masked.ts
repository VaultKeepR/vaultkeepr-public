


































import { pasteFill, valuesMatchAfterMask } from "./paste";


function yieldToMicrotasks(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}










export async function fillMaskedInput(
field: HTMLInputElement,
value: string)
: Promise<boolean> {
  if (!field) return false;


  try {
    field.focus();
  } catch {

  }
  field.value = value;
  try {
    field.dispatchEvent(new InputEvent("input", {
      bubbles: true,
      cancelable: true,
      inputType: "insertText",
      data: value
    }));
  } catch {

    field.dispatchEvent(new Event("input", { bubbles: true }));
  }

  await yieldToMicrotasks();
  await new Promise((r) => setTimeout(r, 20));

  if (valuesMatchAfterMask(field.value, value)) {
    return true;
  }


  field.value = value;
  try {
    field.dispatchEvent(new InputEvent("input", {
      bubbles: true,
      cancelable: true,
      inputType: "insertReplacementText",
      data: value
    }));
  } catch {
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
  await yieldToMicrotasks();
  await new Promise((r) => setTimeout(r, 20));
  return valuesMatchAfterMask(field.value, value);
}






export async function fillWithPasteFallback(
field: HTMLInputElement,
value: string)
: Promise<boolean> {

  if (await fillMaskedInput(field, value)) return true;

  await pasteFill(field, value, { focus: true, dispatchBeforeInput: true });
  await yieldToMicrotasks();
  await new Promise((r) => setTimeout(r, 20));
  if (valuesMatchAfterMask(field.value, value)) return true;



  field.value = value;
  field.dispatchEvent(new Event("input", { bubbles: true }));
  return valuesMatchAfterMask(field.value, value);
}