export { main, USAGE, parseArgs, commandMenu, MENU_ACTIONS, type CommandMenuOptions, type MainOptions, type MenuAction } from "./cli";
export { runPair, type PairCommandOptions } from "./pairing";
export {
  runAdd,
  runAgentMandate,
  runDelete,
  runEdit,
  runGet,
  runList,
  runStatus,
  runSync,
  runCompletions,
  listDelegatableEntries,
  completionScript,
  type AddOptions,
  type AgentMandateOptions,
  type AgentMenuEntry,
  type CommandOptions,
  type DeleteOptions,
  type EditOptions,
  type GetOptions,
  type ListOptions,
  type StatusOptions,
  type SyncOptions
} from "./commands";
export {
  AGENT_SUBCOMMANDS,
  agentBinaryCandidates,
  agentUsage,
  resolveAgentBinaries,
  runAgentDispatch,
  spawnAgentBinary,
  type AgentBinaries,
  type AgentDispatchOptions,
  type AgentSubcommand
} from "./agent";
export {
  configPaths,
  ensurePrivateDir,
  migrateLegacyConfigDir,
  vaultkeeprConfigDir,
  CONFIG_DIR_ENV,
  CONFIG_DIR_NAME,
  LEGACY_CONFIG_DIR_NAME,
  type VaultkeeprPaths
} from "./config";
export {
  accountForIdentity,
  identityFromPairPayload,
  loadIdentity,
  parseIdentity,
  payloadKeyMaterial,
  saveIdentity,
  type PairedIdentity,
  type VaultAccount
} from "./identity";
export {
  buildEntry,
  entryKind,
  entryLabel,
  entrySecret,
  filterByKind,
  findEntry,
  formHintForField,
  formValuesFromEntry,
  ENTRY_KINDS,
  FORM_FIELDS,
  isEntryKind,
  KIND_LABELS,
  updateEntryFromValues,
  type ApiEntry,
  type EntryKind,
  type FormField
} from "./entries";
export {
  emptyVault,
  loadLocalVault,
  saveLocalVault,
  type StoredVault
} from "./vault-store";
export {
  buildVaultSummary,
  vaultSummaryPath,
  writeVaultSummary,
  VAULT_SUMMARY_FILENAME
} from "./vault-summary";
export {
  emptySyncState,
  loadSyncState,
  publishVault,
  pullMerge,
  runSyncLoop,
  saveSyncState,
  syncOnce,
  type PullResult,
  type PublishResult,
  type SyncContext,
  type SyncState,
  type SyncTransport
} from "./sync";
export {
  createHttpSyncTransport,
  createPairTransport,
  openPairPayload,
  newPairKeypair,
  pairUri,
  formatProofMessage,
  CID_UPDATE_PREFIX,
  DEFAULT_API_BASE,
  type FetchLike,
  type PairSession,
  type PairStatus,
  type PairTransport
} from "./transport";
export { openVaultPayload, sealVaultPayload, derivePayloadKey } from "./vault-codec";
export { renderQr, renderTerminalQr, QR_QUIET_ZONE } from "./qr";
export {
  renderBanner,
  renderCompactHeader,
  renderMiniHeader,
  WORDMARK,
  WORDMARK_WIDTH,
  MIN_FULL_BANNER_COLUMNS,
  APP_SLOGAN,
  ACCENT_CORAL
} from "./banner";
export {
  clackPrompter,
  plainPrompter,
  interactiveTTY,
  PromptCancelledError,
  type Prompter,
  type PromptChoice,
  type PromptSpinner
} from "./prompts";
export {
  ask,
  colorEnabled,
  defaultIO,
  formatTable,
  palette,
  Spinner,
  type AskOptions,
  type CliIO,
  type Palette
} from "./ui";
export {
  clipboardCandidates,
  copyToClipboard,
  type ClipboardCandidate,
  type ClipboardRunner,
  type CopyResult
} from "./clipboard";
export { formatDate, formatWhen, redactAddress, redactCid } from "./format";
export { VERSION } from "./version";