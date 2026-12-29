package xyz.vaultkeepr.app.autofill

import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.os.CancellationSignal
import android.os.OutcomeReceiver
import android.util.Log
import androidx.annotation.RequiresApi
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.GetCredentialUnknownException
import androidx.credentials.provider.BeginCreateCredentialRequest
import androidx.credentials.provider.BeginCreateCredentialResponse
import androidx.credentials.provider.BeginGetCredentialRequest
import androidx.credentials.provider.BeginGetCredentialResponse
import androidx.credentials.provider.BeginGetPublicKeyCredentialOption
import androidx.credentials.provider.CredentialProviderService
import androidx.credentials.provider.ProviderClearCredentialStateRequest
import androidx.credentials.provider.PublicKeyCredentialEntry

/**
 * Android 14+ credential provider: serves the vault's passkey entries to Chrome and apps
 * through Credential Manager. Coexists with VaultKeeperAutofillService (passwords) — both
 * are declared in the manifest by plugins/withCredentialProvider.js.
 *
 * Request/response plumbing follows the androidx.credentials 1.3.0 provider flow:
 * begin-get lists matched passkeys as PublicKeyCredentialEntry with a mutable PendingIntent;
 * PasskeyUnlockActivity computes the ES256 assertion and returns it via
 * PendingIntentHandler.setGetCredentialResponse.
 */
@RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
class VaultKeeperCredentialProviderService : CredentialProviderService() {

  companion object {
    private const val TAG = "VKCredProvider"
    private const val EXTRA_INDEX = "vk_passkey_index"
    private const val REQUEST_CODE_BASE = 5000
  }

  override fun onBeginCreateCredentialRequest(
    request: BeginCreateCredentialRequest,
    cancellationSignal: CancellationSignal,
    callback: OutcomeReceiver<BeginCreateCredentialResponse, CreateCredentialException>,
  ) {
    // Creating new passkeys from foreign sites is not supported yet: only serving
    // existing vault entries. Empty response = we offer nothing for this create.
    callback.onResult(BeginCreateCredentialResponse(emptyList()))
  }

  override fun onBeginGetCredentialRequest(
    request: BeginGetCredentialRequest,
    cancellationSignal: CancellationSignal,
    callback: OutcomeReceiver<BeginGetCredentialResponse, GetCredentialException>,
  ) {
    try {
      val options = request.beginGetCredentialOptions
        .filterIsInstance<BeginGetPublicKeyCredentialOption>()
      if (options.isEmpty()) {
        callback.onResult(BeginGetCredentialResponse())
        return
      }
      // Fail closed: an option whose rpId is missing/unparsable matches nothing.
      val optionRpIds = options.map { option ->
        option to PasskeyStore.rpIdFromRequestJson(option.requestJson)
      }
      val all = PasskeyStore.load(this)
      val matched = all.withIndex().mapNotNull { (index, entry) ->
        val entryRpId = entry.optString("rpId")
        val option = optionRpIds.firstOrNull { (_, requestRpId) ->
          requestRpId != null && PasskeyStore.rpMatches(requestRpId, entryRpId)
        }?.first ?: return@mapNotNull null
        Triple(index, entry, option)
      }
      if (matched.isEmpty()) {
        callback.onResult(BeginGetCredentialResponse())
        return
      }

      val entries = matched.map { (index, entry, option) ->
        val rpId = entry.optString("rpId")
        val intent = Intent(this, PasskeyUnlockActivity::class.java)
          .putExtra(EXTRA_INDEX, index)
          .putExtra("rpId", rpId)
        // FLAG_MUTABLE is required: Credential Manager attaches the final request to this
        // intent when the entry is selected (and replaces the selector UI on cancel).
        val pendingIntent = PendingIntent.getActivity(
          this,
          REQUEST_CODE_BASE + index,
          intent,
          PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val userName = entry.optString("userName").ifBlank {
          entry.optString("userDisplayName").ifBlank { rpId }
        }
        val displayName = entry.optString("userDisplayName").ifBlank { userName }
        val builder = PublicKeyCredentialEntry.Builder(
          this,
          userName,
          pendingIntent,
          option
        )
          .setAutoSelectAllowed(false)
        if (displayName.isNotBlank()) builder.setDisplayName(displayName)
        builder.build()
      }
      callback.onResult(BeginGetCredentialResponse(entries))
    } catch (e: Exception) {
      Log.w(TAG, "begin get failed", e)
      callback.onError(GetCredentialUnknownException(e.message))
    }
  }

  override fun onClearCredentialStateRequest(
    request: ProviderClearCredentialStateRequest,
    cancellationSignal: CancellationSignal,
    callback: OutcomeReceiver<Void?, ClearCredentialException>,
  ) {
    // Stateless provider: the passkey cache is overwritten by every vault export,
    // nothing else to clear.
    callback.onResult(null)
  }
}
