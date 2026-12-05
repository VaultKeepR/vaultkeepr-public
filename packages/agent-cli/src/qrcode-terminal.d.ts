declare module "qrcode-terminal" {
  const qrcode: {
    generate(
      text: string,
      options?: { small?: boolean },
      callback?: (rendered: string) => void
    ): void;
    setErrorLevel(level: "L" | "M" | "Q" | "H"): void;
  };
  export default qrcode;
}
