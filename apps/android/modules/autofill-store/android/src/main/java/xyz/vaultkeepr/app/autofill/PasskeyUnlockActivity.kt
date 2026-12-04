package xyz.vaultkeepr.app.autofill

import android.app.Activity
import android.content.Intent
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.util.Log
import androidx.credentials.GetCredentialResponse
import androidx.credentials.provider.GetPublicKeyCredentialOption
import androidx.credentials.provider.PendingIntentHandler
import androidx.credentials.provider.ProviderGetCredentialRequest
import androidx.credentials.GetPublicKeyCredentialResponse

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

  private fun authenticate() {
    val builder = BiometricPrompt.Builder(this)
      .setTitle("VaultKeepR")
      .setSubtitle("Vérifiez-vous pour utiliser la passkey")
    if (Build.VERSION.SDK_INT >= 30) {
      builder.setAllowedAuthenticators(
        BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.BIOMETRIC_WEAK
      )
    }
    builder.setNegativeButton(getString(android.R.string.cancel), mainExecutor) { _, _ -> finish() }
    builder.build().authenticate(
      BiometricPrompt.CryptoObject(null as javax.crypto.Cipher?),
      CancellationSignal(),
      mainExecutor,
      object : BiometricPrompt.AuthenticationCallback() {
        override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) {
          runOnUiThread { serve() }
        }

        override fun onAuthenticationError(code: Int, errString: CharSequence?) {
          runOnUiThread { finish() }
        }
      }
    )
  }

  private fun serve() {
    try {
      val index = intent.getIntExtra(EXTRA_INDEX, -1)
      val entries = PasskeyStore.load(this)
      if (index < 0 || index >= entries.size) { finish(); return }
      val entry = entries[index]

      val request: ProviderGetCredentialRequest =
        PendingIntentHandler.retrieveProviderGetCredentialRequest(intent)
      val option = request.credentialOptions.filterIsInstance<GetPublicKeyCredentialOption>().first()
      val challenge = PasskeyStore.challengeFromRequestJson(option.requestJson)
      if (challenge == null) { finish(); return }

      val assertion = PasskeyStore.buildAssertionJson(entry, challenge)
      if (assertion == null) { finish(); return }

      // Persist the counter so replays are rejected by the relying party.
      entry.put("counter", entry.optInt("counter", 0) + 1)
      val all = entries.toMutableList()
      all[index] = entry
      PasskeyStore.persist(this, all)

      val resultIntent = PendingIntentHandler.setGetCredentialResponse(
        Intent(),
        GetCredentialResponse(GetPublicKeyCredentialResponse(assertion))
      )
      setResult(RESULT_OK, resultIntent)
      finish()
    } catch (e: Exception) {
      Log.w(TAG, "passkey assertion failed", e)
      finish()
    }
  }
}
