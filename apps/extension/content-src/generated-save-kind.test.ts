import { describe, it, expect } from "vitest";
import { decideSaveKind, decideGeneratedSaveKind } from "./login-detect";

const PAGE = "https://shop.example/signup";
const PWD = "Tr0ub4dor&3xyzQ9";

describe("decideGeneratedSaveKind : proposer d'enregistrer un mot de passe généré", () => {
  it("propose l'ajout sans nom d'utilisateur quand rien n'est enregistré pour le site", () => {
    expect(decideGeneratedSaveKind([], { url: PAGE, username: "", password: PWD })).toBe("add");
  });

  it("ne propose rien si ce mot de passe est déjà enregistré pour le site", () => {
    const entries = [{ id: "1", url: PAGE, username: "alice@example.com", password: PWD }];
    expect(decideGeneratedSaveKind(entries, { url: PAGE, username: "", password: PWD })).toBeNull();
  });

  it("ne propose rien sans mot de passe", () => {
    expect(decideGeneratedSaveKind([], { url: PAGE, username: "", password: "" })).toBeNull();
  });

  it("garde la règle habituelle : sans nom, decideSaveKind ne propose rien", () => {
    expect(decideSaveKind([], { url: PAGE, username: "", password: PWD })).toBeNull();
  });
});
