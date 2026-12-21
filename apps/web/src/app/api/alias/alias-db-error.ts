import { NextResponse } from "next/server";


export function aliasDbErrorResponse(e: unknown, logPrefix: string): NextResponse {
  const msg = e instanceof Error ? e.message : String(e);
  console.error(logPrefix, e);
  if (msg.includes("DATABASE_URL") || msg.includes("ALIAS_DATABASE_URL")) {
    return NextResponse.json(
      {
        error:
        "Alias : PostgreSQL non configuré. Définissez DATABASE_URL ou ALIAS_DATABASE_URL sur le serveur Next.js.",
        detail: msg
      },
      { status: 503 }
    );
  }
  if (/relation .* does not exist/i.test(msg) || /relation.*n'existe pas/i.test(msg)) {
    return NextResponse.json(
      {
        error:
        "Alias : tables SQL manquantes. Appliquez packages/alias/migrations/001_init.sql puis 002_main_alias_active.sql sur cette base.",
        detail: msg
      },
      { status: 503 }
    );
  }
  if (/ECONNREFUSED|connection refused|connect ECONNREFUSED/i.test(msg)) {
    return NextResponse.json(
      {
        error: "Alias : connexion PostgreSQL refusée (hôte, port, pare-feu ou service arrêté).",
        detail: msg
      },
      { status: 503 }
    );
  }
  return NextResponse.json({ error: "Erreur base de données", detail: msg }, { status: 500 });
}