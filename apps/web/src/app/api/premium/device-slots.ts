/**
 * Fait de la place pour un nouvel appareil quand la limite est atteinte :
 * on retire l'appareil vu le moins récemment (réinstallations, anciens appareils).
 * Le statut premium se vérifie avec la clé, indépendamment de cette liste.
 */
export type DeviceSlot = { deviceId: string; lastSeenAt?: string; activatedAt?: string };

function seenAt(d: DeviceSlot): number {
  return Date.parse(d.lastSeenAt || d.activatedAt || "") || 0;
}

/** Renvoie les appareils à garder pour qu'un nouvel appareil tienne dans `limit`. */
export function makeRoomForDevice<T extends DeviceSlot>(devices: T[], limit: number): T[] {
  const newestFirst = [...devices].sort((a, b) => seenAt(b) - seenAt(a));
  return newestFirst.slice(0, Math.max(0, limit - 1));
}
