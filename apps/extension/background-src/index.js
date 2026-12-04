

















import { setupPhishingDetection } from "./phishing.js";
import { setupDappTracking } from "./dapp-tracking.js";
import { setupMessageHandlers } from "./messaging.js";
import { setupNavigationHandlers, updateUI, recordUploadStatus } from "./navigation.js";
import { initializeVaultSync } from "./vault-sync.js";
import {
  initPersistSession,
  initPersistSessionSync } from
"./storage.js";

import { logger } from "@vaultkeepr/logger";

logger.debug("[VK-bg] Initializing VaultKeepR background script...");



initPersistSession();
initPersistSessionSync();


setupPhishingDetection().catch(() => {});


setupDappTracking();


setupMessageHandlers();


setupNavigationHandlers();


// Le CID du dernier envoi est enregistré pour Réglages (sans notification à chaque synchro).
initializeVaultSync({ updateUI, notifyUploadResult: recordUploadStatus });

logger.debug("[VK-bg] All modules initialized.");