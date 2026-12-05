
































export interface PasteFillOptions {

  focus?: boolean;





  dispatchBeforeInput?: boolean;
}










export async function pasteFill(
field: HTMLInputElement | HTMLTextAreaElement,
value: string,
options: PasteFillOptions = {})
: Promise<boolean> {
  const { focus = true, dispatchBeforeInput = false } = options;
  if (focus) {
    try {
      field.focus();
    } catch {

    }
  }



  let caret = 0;
  try {
    caret = field.selectionStart ?? 0;
  } catch {

  }




  const data = createDataTransfer(value);



  let pasteEvent: ClipboardEvent;
  try {
    pasteEvent = new ClipboardEvent("paste", {
      clipboardData: data,
      bubbles: true,
      cancelable: true
    });
  } catch {

    pasteEvent = new Event("paste", { bubbles: true, cancelable: true }) as ClipboardEvent;
    try {
      Object.defineProperty(pasteEvent, "clipboardData", { value: data });
    } catch {


    }
  }
  if (dispatchBeforeInput) {
    try {
      const before = new InputEvent("beforeinput", {
        bubbles: true,
        cancelable: true,
        inputType: "insertFromPaste",
        data: value
      });
      field.dispatchEvent(before);
    } catch {

    }
  }
  field.dispatchEvent(pasteEvent);



  await Promise.resolve();
  await new Promise((r) => setTimeout(r, 50));

  try {
    field.setSelectionRange?.(caret + value.length, caret + value.length);
  } catch {

  }




  return true;
}






function createDataTransfer(text: string): DataTransfer {
  try {
    const dt = new DataTransfer();
    dt.setData("text/plain", text);
    return dt;
  } catch {

    const dt = {
      types: ["text/plain"],
      getData: (type: string) => type === "text/plain" ? text : "",
      setData: (type: string, val: string) => {
        if (type === "text/plain") (dt as unknown as Record<string, string>)["text"] = val;
      },
      clearData: () => {
        (dt as unknown as Record<string, string>)["text"] = "";
      },
      files: [] as File[],
      items: [] as DataTransferItem[]
    };
    return dt as unknown as DataTransfer;
  }
}






export function valuesMatchAfterMask(input: string, target: string): boolean {
  const normalize = (s: string) => s.replace(/[\s\-_]/g, "");
  return normalize(input) === normalize(target);
}