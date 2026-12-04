package xyz.vaultkeepr.app.autofill

import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.util.Log
import androidx.credentials.provider.BeginCreateCredentialCallback
import androidx.credentials.provider.BeginCreateCredentialRequest
import androidx.credentials.provider.BeginCreateCredentialResponse
import androidx.credentials.provider.BeginGetCredentialCallback
import androidx.credentials.provider.BeginGetCredentialException
import androidx.credentials.provider.BeginGetCredentialRequest
import androidx.credentials.provider.BeginGetCredentialResponse
import androidx.credentials.provider.BeginGetPublicKeyCredentialOption
import androidx.credentials.provider.ClearCredentialStateCallback
import androidx.credentials.provider.ClearCredentialStateRequest
import androidx.credentials.provider.CredentialProviderService
import androidx.credentials.provider.GetPublicKeyCredentialOption
import androidx.credentials.provider.PendingIntentHandler
import androidx.credentials.provider.PublicKeyCredentialEntry

/**
 * Android 14+ credential provider: serves the vault's passkey entries to Chrome and apps
 * through Credential Manager. Coexists with VaultKeeperAutofillService (passwords) — both
 * are declared in the manifest by plugins/withCredentialProvider.js.
 *
 * Request/response plumbing follows the androidx.credentials.provider provider flow
 * (Bitwarden-style): begin-get lists matched passkeys as PublicKeyCredentialEntry with a
 * PendingIntent; PasskeyUnlockActivity computes the ES256 assertion and returns it via
 * PendingIntentHandler.setGetCredentialResponse.
 */
class VaultKeeperCredentialProviderService : CredentialProviderService() {

  companion object {
    private const val TAG = "VKCredProvider"
    private const val EXTRA_INDEX = "vk_passkey_index"
    private const val REQUEST_CODE_BASE = 5000
  }

  override fun onBeginCreateCredential(
    request: BeginCreateCredentialRequest,
    cancellationSignal: CancellationSignal,
    callback: BeginCreateCredentialCallback,
  ) {
    // Creating new passkeys from foreign sites is not supported yet: only serving
    // existing vault entries. Empty response = we offer nothing for this create.
    callback.onSuccess(BeginCreateCredentialResponse(emptyList()))
  }

  override fun onBeginGetCredential(
    request: BeginGetCredentialRequest,
    cancellationSignal: CancellationSignal,
    callback: BeginGetCredentialCallback,
  ) {
    try {
      val options = request.credentialOptions.filterIsInstance<GetPublicKeyCredentialOption>()
      if (options.isEmpty()) {
        callback.onSuccess(BeginGetCredentialResponse(emptyList()))
        return
      }
      val rpIds = options.mapNotNull { PasskeyStore.rpIdFromRequestJson(it.requestJson) }
      val all = PasskeyStore.load(this)
      val matched = all.withIndex().filter { (_, e) ->
        rpIds.isEmpty() || rpIds.any { PasskeyStore.rpMatches(it, e.optString("rpId")) }
      }
      if (matched.isEmpty()) {
        callback.onSuccess(BeginGetCredentialResponse(emptyList()))
        return
      }

      val option = options.first()
      val entries = matched.map { (index, entry) ->
        val rpId = entry.optString("rpId")
        val intent = Intent(this, PasskeyUnlockActivity::class.java)
          .putExtra(EXTRA_INDEX, index)
          .putExtra("rpId", rpId)
        val pendingIntent = PendingIntent.getActivity(
          this,
          REQUEST_CODE_BASE + index,
          intent,
          PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        PublicKeyCredentialEntry.Builder(
          this,
          entry.optString("userDisplayName").ifBlank { entry.optString("userName").ifBlank { rpId } },
          pendingIntent,
          BeginGetPublicKeyCredentialOption(
            request.candidateQueryData ?: Bundle(),
            option.id,
            option.requestJson,
            option.clientDataHash
          )
        )
          .setId(entry.optString("credentialId"))
          .setAutoSelectAllowed(false)
          .build()
      }
      callback.onSuccess(BeginGetCredentialResponse(entries))
    } catch (e: Exception) {
      Log.w(TAG, "begin get failed", e)
      callback.onError(
        BeginGetCredentialException(BeginGetCredentialException.TYPE_NO_CREDENTIALS)
      )
    }
  }

  override fun onClearCredentialState(
    request: ClearCredentialStateRequest,
    cancellationSignal: CancellationSignal,
    callback: ClearCredentialStateCallback,
  ) {
    // Stateless provider: the passkey cache is overwritten by every vault export,
    // nothing else to clear.
    callback.onSuccess(null)
  }
}
