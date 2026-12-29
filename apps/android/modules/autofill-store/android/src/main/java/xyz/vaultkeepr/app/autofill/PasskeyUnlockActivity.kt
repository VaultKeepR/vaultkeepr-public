package xyz.vaultkeepr.app.autofill

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.util.Log
import androidx.annotation.RequiresApi
import androidx.credentials.GetCredentialResponse
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import androidx.credentials.provider.PendingIntentHandler
import androidx.credentials.provider.ProviderGetCredentialRequest
import java.security.MessageDigest

/**
 * Serves one passkey assertion: biometric gate (user verification), then the ES256
 * signature over authData||SHA256(clientDataJSON) computed by PasskeyStore. The result
 * is handed back to Credential Manager through PendingIntentHandler.
 */
class PasskeyUnlockActivity : Activity() {

  companion object {
    private const val TAG = "VKPasskeys"
    private const val EXTRA_INDEX = "vk_passkey_index"
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT < 34) {
      finish()
      return
    }
    authenticate()
  }

  // USE_BIOMETRIC is declared by the app manifest (app.json android.permissions);
  // the library module's own manifest cannot see it, hence the lint suppression.
  @SuppressLint("MissingPermission")
  private fun authenticate() {
    val builder = BiometricPrompt.Builder(this)
      .setTitle("VaultKeepR")
      .setSubtitle("Vérifiez-vous pour utiliser la passkey")
    if (Build.VERSION.SDK_INT >= 30) {
      // BIOMETRIC_WEAK accepts both Class 2 and Class 3 biometrics for non-crypto auth.
      builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK)
    }
    builder.setNegativeButton(getString(android.R.string.cancel), mainExecutor) { _, _ -> finish() }
    builder.build().authenticate(
      CancellationSignal(),
      mainExecutor,
      object : BiometricPrompt.AuthenticationCallback() {
        override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
          runOnUiThread {
            if (Build.VERSION.SDK_INT >= 34) serve() else finish()
          }
        }

        override fun onAuthenticationError(code: Int, errString: CharSequence) {
          runOnUiThread { finish() }
        }
      }
    )
  }

  @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
  private fun serve() {
    try {
      val index = intent.getIntExtra(EXTRA_INDEX, -1)
      val entries = PasskeyStore.load(this)
      if (index < 0 || index >= entries.size) { finish(); return }
      val entry = entries[index]

      val request: ProviderGetCredentialRequest =
        PendingIntentHandler.retrieveProviderGetCredentialRequest(intent)
          ?: run { finish(); return }
      val option = request.credentialOptions
        .filterIsInstance<GetPublicKeyCredentialOption>()
        .firstOrNull() ?: run { finish(); return }

      // Never sign for a relying party other than the one this entry belongs to.
      // Missing/unparsable rpId fails closed instead of skipping validation.
      val rpId = entry.optString("rpId")
      val requestRpId = PasskeyStore.rpIdFromRequestJson(option.requestJson)
      if (requestRpId == null || !PasskeyStore.rpMatches(requestRpId, rpId)) {
        finish(); return
      }

      val challenge = PasskeyStore.challengeFromRequestJson(option.requestJson)
      if (challenge == null) { finish(); return }

      val clientDataHash = option.clientDataHash
      val origin = if (clientDataHash == null) callerOrigin(request) else ""
      if (clientDataHash == null && origin == null) { finish(); return }
      val assertion = PasskeyStore.buildAssertionJson(entry, challenge, origin ?: "", clientDataHash)
      if (assertion == null) { finish(); return }

      // Persist the counter so replays are rejected by the relying party.
      entry.put("counter", entry.optInt("counter", 0) + 1)
      val all = entries.toMutableList()
      all[index] = entry
      PasskeyStore.persist(this, all)

      val resultIntent = Intent()
      PendingIntentHandler.setGetCredentialResponse(
        resultIntent,
        GetCredentialResponse(PublicKeyCredential(assertion))
      )
      setResult(RESULT_OK, resultIntent)
      finish()
    } catch (e: Exception) {
      Log.w(TAG, "passkey assertion failed", e)
      finish()
    }
  }

  /**
   * WebAuthn origin for callers that do not supply clientDataHash: Android apps use
   * "android:apk-key-hash:<base64url(sha256(signing cert))>". Mirrors AndroidX
   * CallingAppInfo: multi-signer apps use apkContentsSigners, normal single-signer apps
   * use signingCertificateHistory[0]. Returns null (fail closed) when no signer is available.
   */
  @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
  private fun callerOrigin(request: ProviderGetCredentialRequest): String? {
    return try {
      val signingInfo = request.callingAppInfo.signingInfo
      val signers = if (signingInfo.hasMultipleSigners()) {
        signingInfo.apkContentsSigners
      } else {
        signingInfo.signingCertificateHistory
      }
      val signer = signers?.firstOrNull() ?: return null
      val digest = MessageDigest.getInstance("SHA-256").digest(signer.toByteArray())
      "android:apk-key-hash:${PasskeyStore.b64Url(digest)}"
    } catch (e: Exception) {
      Log.w(TAG, "caller origin unavailable", e)
      null
    }
  }
}
