

















const COMBOBOX_ROOT_SELECTORS = [
'[role="combobox"]',
".react-select__control",
".react-select__input input",
".MuiAutocomplete-root",
".MuiAutocomplete-input",
'[data-downshift]',
'[data-headlessui-combobox]',
'[data-headlessui-listbox]',
".select2-container",
".chosen-container",
".choices",
".vs__dropdown-toggle"];



const OPTION_LIST_SELECTORS = [
'[role="listbox"]',
".react-select__menu",
".MuiAutocomplete-listbox",
".MuiAutocomplete-popper",
'[data-headlessui-listbox-options]',
".select2-results__options",
".chosen-results",
".choices__list--dropdown",
".vs__dropdown-menu"];



const OPTION_ITEM_SELECTORS = [
'[role="option"]',
".react-select__option",
".MuiAutocomplete-option",
'[data-headlessui-listbox-option]',
".select2-results__option",
".chosen-results li",
".choices__item--choice",
".vs__dropdown-option"];




export interface DropdownFillResult {
  ok: boolean;

  strategy: "keyboard" | "click";

  selectedOption: HTMLElement | null;
}









export async function fillCustomDropdown(
root: HTMLElement,
value: string)
: Promise<DropdownFillResult> {
  if (!root || !value) return { ok: false, strategy: "keyboard", selectedOption: null };

  const combobox = findComboboxRoot(root);
  if (!combobox) return { ok: false, strategy: "keyboard", selectedOption: null };

  const target = normalizeText(value);


  const input = findComboboxInput(combobox);
  if (input) {
    try {
      input.focus();
    } catch (_) {}


    clearComboboxInput(input);
    typeValue(input, value);


    await openListbox(input);
    const listbox = findListbox(combobox);
    if (listbox) {
      const option = await findAndSelectOption(listbox, target);
      if (option) {
        return { ok: true, strategy: "keyboard", selectedOption: option };
      }
    }
  }



  try {
    combobox.click();
  } catch (_) {}
  await sleep(200);

  const listbox = findListbox(combobox);
  if (listbox) {
    const option = findOptionByText(listbox, target);
    if (option) {
      try {
        option.click();
        return { ok: true, strategy: "click", selectedOption: option };
      } catch (_) {}
    }
  }

  return { ok: false, strategy: "click", selectedOption: null };
}






function findComboboxRoot(el: HTMLElement): HTMLElement | null {

  for (const sel of COMBOBOX_ROOT_SELECTORS) {
    if (el.matches(sel)) return el;
  }


  let cur: HTMLElement | null = el.parentElement;
  while (cur) {
    for (const sel of COMBOBOX_ROOT_SELECTORS) {
      if (cur.matches(sel)) return cur;
    }
    cur = cur.parentElement;
  }
  return null;
}




function findComboboxInput(combobox: HTMLElement): HTMLInputElement | null {

  if (combobox instanceof HTMLInputElement) return combobox;

  const input = combobox.querySelector<HTMLInputElement>(
    'input[type="text"], input:not([type]), input[type="search"]'
  );
  return input;
}




function findListbox(combobox: HTMLElement): HTMLElement | null {

  for (const sel of OPTION_LIST_SELECTORS) {
    const el = combobox.querySelector<HTMLElement>(sel);
    if (el && el.offsetHeight > 0) return el;
  }

  for (const sel of OPTION_LIST_SELECTORS) {
    const el = document.querySelector<HTMLElement>(sel);
    if (el && el.offsetHeight > 0) return el;
  }
  return null;
}




function clearComboboxInput(input: HTMLInputElement): void {
  try {
    input.focus();
    input.select();
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Backspace", bubbles: true })
    );

    const nativeSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )?.set;
    if (nativeSetter) nativeSetter.call(input, "");else
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  } catch (_) {}
}


function typeValue(input: HTMLInputElement, value: string): void {
  const nativeSetter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )?.set;
  if (nativeSetter) nativeSetter.call(input, value);else
  input.value = value;


  input.dispatchEvent(
    new InputEvent("input", { bubbles: true, inputType: "insertText", data: value })
  );


  for (const char of value) {
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: char, bubbles: true })
    );
    input.dispatchEvent(
      new KeyboardEvent("keypress", { key: char, bubbles: true })
    );
    input.dispatchEvent(
      new KeyboardEvent("keyup", { key: char, bubbles: true })
    );
  }
}


async function openListbox(input: HTMLInputElement): Promise<void> {
  input.dispatchEvent(
    new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, keyCode: 40 })
  );
  await sleep(150);
}







async function findAndSelectOption(
listbox: HTMLElement,
target: string)
: Promise<HTMLElement | null> {
  const options = listbox.querySelectorAll<HTMLElement>(
    OPTION_ITEM_SELECTORS.join(", ")
  );

  if (options.length === 0) {

    const option = findOptionByText(listbox, target);
    if (option) {
      option.click();
      return option;
    }
    return null;
  }


  let match: HTMLElement | null = null;
  let matchIndex = -1;
  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    const text = normalizeText(opt.textContent || "");
    const ariaLabel = normalizeText(opt.getAttribute("aria-label") || "");
    if (text.includes(target) || ariaLabel.includes(target)) {

      if (text === target || ariaLabel === target) {
        match = opt;
        matchIndex = i;
        break;
      }
      if (!match) {
        match = opt;
        matchIndex = i;
      }
    }
  }

  if (!match) return null;


  const input = document.activeElement;
  if (input instanceof HTMLInputElement) {
    for (let i = 0; i < matchIndex; i++) {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, keyCode: 40 })
      );
    }
    await sleep(50);
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, keyCode: 13 })
    );
    return match;
  }


  try {
    match.click();
  } catch (_) {}
  return match;
}




function findOptionByText(
container: HTMLElement,
target: string)
: HTMLElement | null {
  const options = container.querySelectorAll<HTMLElement>(
    OPTION_ITEM_SELECTORS.join(", ")
  );
  for (const opt of options) {
    const text = normalizeText(opt.textContent || "");
    if (text === target || text.includes(target)) return opt;
  }

  for (const child of Array.from(container.children)) {
    if (!(child instanceof HTMLElement)) continue;
    const text = normalizeText(child.textContent || "");
    if (text === target || text.includes(target)) return child;
  }
  return null;
}




function normalizeText(text: string): string {
  return text.
  toLowerCase().
  normalize("NFD").
  replace(/[\u0300-\u036f]/g, "").
  replace(/\s+/g, " ").
  trim();
}


function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}






export function isCustomDropdown(el: HTMLElement): boolean {
  return findComboboxRoot(el) !== null;
}




export function findCustomDropdownRoot(el: HTMLElement): HTMLElement | null {
  return findComboboxRoot(el);
}