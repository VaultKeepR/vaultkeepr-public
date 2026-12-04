






import type { VaultEntry, Identity } from "../types.js";
import type { DAppVisit } from "../hooks/useDAppTracker";





export interface MessageMap {

  GET_VAULT_ENTRIES: {
    req: {type: "GET_VAULT_ENTRIES";};
    res: {entries?: VaultEntry[];locked?: boolean;} | VaultEntry[];
  };
  ADD_ENTRY: {
    req: {type: "ADD_ENTRY";data: VaultEntry;};
    res: {
      ok: boolean;
      openedApp?: boolean;
      focusedApp?: boolean;
      cid?: string;
    };
  };
  UPDATE_ENTRY: {
    req: {type: "UPDATE_ENTRY";data: VaultEntry | Record<string, unknown>;};
    res: {
      ok: boolean;
      openedApp?: boolean;
      focusedApp?: boolean;
      cid?: string;
    };
  };
  DELETE_ENTRY: {
    req: {type: "DELETE_ENTRY";data: {id: string;};};
    res: {ok: boolean;openedApp?: boolean;focusedApp?: boolean;};
  };


  UPLOAD_TO_IPFS: {
    req: {
      type: "UPLOAD_TO_IPFS";
      password?: string;
      useCachedPassword?: boolean;
      forceOverwrite?: boolean;
    };
    res: {ok: boolean;cid?: string;error?: string;remoteNewer?: boolean;};
  };
  SYNC_FROM_IPFS: {
    req: {type: "SYNC_FROM_IPFS";manual?: boolean;};
    res: {ok: boolean;applied?: boolean;error?: string;};
  };
  UNLOCK_FROM_IPFS: {
    req: {type: "UNLOCK_FROM_IPFS";password: string;};
    res: {ok: boolean;entries?: VaultEntry[];error?: string;};
  };


  GET_EXTENSION_CONNECTED: {
    req: {type: "GET_EXTENSION_CONNECTED";};
    res: {connected: boolean;};
  };
  GET_LAST_UPLOAD_STATUS: {
    req: {type: "GET_LAST_UPLOAD_STATUS";};
    res: {ok?: boolean;cid?: string;error?: string;ts?: number;} | null;
  };
  GET_STORACHA_SYNC: {
    req: {type: "GET_STORACHA_SYNC";};
    res: {synced?: boolean;lastSync?: number;error?: string;};
  };


  CREATE_LOCAL_VAULT: {
    req: {
      type: "CREATE_LOCAL_VAULT";
      password: string;
      entries: VaultEntry[];
    };
    res: {ok: boolean;error?: string;};
  };
  GET_HAS_LOCAL_BACKUP: {
    req: {type: "GET_HAS_LOCAL_BACKUP";};
    res: {hasBackup: boolean;};
  };
  RESTORE_FROM_BACKUP: {
    req: {type: "RESTORE_FROM_BACKUP";password: string;};
    res: {ok: boolean;entries?: VaultEntry[];error?: string;};
  };


  SCHEDULE_CLIPBOARD_CLEAR: {
    req: {type: "SCHEDULE_CLIPBOARD_CLEAR";};
    res: {ok: boolean;};
  };


  LOG_ERROR: {
    req: {
      type: "LOG_ERROR";
      error: string;
      stack?: string;
      component?: string;
    };
    res: void;
  };


  GET_UNLOCK_DELEGATION_STATUS: {
    req: {type: "GET_UNLOCK_DELEGATION_STATUS";};
    res:
    {status: "none";} |
    {status: "expired";} |
    {status: "otherWallet";expiresAtMs: number;} |
    {status: "active";expiresAtMs: number;};
  };
  SIGN_UNLOCK_DELEGATION: {
    req: {type: "SIGN_UNLOCK_DELEGATION";};
    res: {ok: boolean;error?: string;};
  };


  GET_DAPP_VISITS: {
    req: {type: "GET_DAPP_VISITS";};
    res: Record<string, DAppVisit>;
  };
  CLEAR_DAPP_VISITS: {
    req: {type: "CLEAR_DAPP_VISITS";};
    res: {ok: boolean;};
  };


  RECOVER_FRAGMENTED: {
    req: {type: "RECOVER_FRAGMENTED";vault: any;password: string;};
    res: {ok: boolean;entries?: VaultEntry[];error?: string;};
  };








  LIST_ALIASES: {
    req: {type: "LIST_ALIASES";};
    res: {
      ok: boolean;
      error?: string;
      data?: {
        mainAddress: string | null;
        mainAliasActive?: boolean | null;
        aliases: Array<{
          id: string;
          address: string;
          siteName: string | null;
          active: boolean;
          createdAt?: string;
        }>;
      };
    };
  };
  CREATE_ALIAS_FROM_PANEL: {
    req: {
      type: "CREATE_ALIAS_FROM_PANEL";
      data: {
        realDestination: string;
        siteName?: string | null;
        licenseKey?: string | null;
      };
    };
    res: {
      ok: boolean;
      error?: string;
      data?: {
        id: string;
        address: string;
        siteName: string | null;
        active: boolean;
      };
    };
  };
  TOGGLE_ALIAS_ACTIVE: {
    req: {
      type: "TOGGLE_ALIAS_ACTIVE";
      data: {aliasId: string;active: boolean;};
    };
    res: {
      ok: boolean;
      error?: string;
      data?: {ok: boolean;active: boolean;};
    };
  };
  TOGGLE_MAIN_ALIAS_ACTIVE: {
    req: {type: "TOGGLE_MAIN_ALIAS_ACTIVE";data: {active: boolean;};};
    res: {
      ok: boolean;
      error?: string;
      data?: {ok: boolean;mainAliasActive: boolean;};
    };
  };
  DELETE_ALIAS: {
    req: {type: "DELETE_ALIAS";data: {aliasId: string;};};
    res: {ok: boolean;error?: string;data?: {ok: boolean;};};
  };


  GET_DECRYPTED_SECRET_KEY: {
    req: {type: "GET_DECRYPTED_SECRET_KEY";};
    res: {ok: boolean;error?: string;secretKey?: string | null;};
  };


  GET_CACHED_PASSWORD: {
    req: {type: "GET_CACHED_PASSWORD";};
    res: {ok: boolean;error?: string;password?: string | null;};
  };


  FILL: {
    req: {type: "FILL";username: string;password: string;usernameType?: "email" | "handle";};
    res: {success: boolean;};
  };
  FILL_IDENTITY: {
    req: {type: "FILL_IDENTITY";identity: Identity;};
    res: {success: boolean;};
  };





  GET_SYNC_CONFLICT: {
    req: {type: "GET_SYNC_CONFLICT";address: string;};
    res: {
      detectedAt: number;
      remoteUpdatedAt: number;
      localUpdatedAt: number;
      remoteCid: string;
      localCid: string | null;
    } | null;
  };
  RESOLVE_SYNC_CONFLICT: {
    req: {type: "RESOLVE_SYNC_CONFLICT";address: string;};
    res: {ok: boolean;error?: string;};
  };
}






export type MessageType = keyof MessageMap;


export type MessageRequest<T extends MessageType> = MessageMap[T]["req"];


export type MessageResponse<T extends MessageType> = MessageMap[T]["res"];


export type AnyMessageRequest = MessageMap[MessageType]["req"];