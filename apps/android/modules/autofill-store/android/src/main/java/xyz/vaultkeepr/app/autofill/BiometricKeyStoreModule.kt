package xyz.vaultkeepr.app.autofill

import android.annotation.SuppressLint
import android.content.Context
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.atomic.AtomicBoolean

/**
 * JS bridge for the biometric unlock secrets (C7). saveSecrets never prompts; unlockSecrets shows
 * one BiometricPrompt per call and resolves null on cancel, lockout or any failure.
 */
class BiometricKeyStoreModule : Module() {
  private val ctx: Context
    get() = requireNotNull(appContext.reactContext?.applicationContext)

  override fun definition() = ModuleDefinition {
    Name("BiometricKeyStore")

    AsyncFunction("saveSecrets") { json: String ->
      BiometricKeyCrypto.save(ctx, json)
    }

    Function("hasSecrets") {
      BiometricKeyCrypto.hasData(ctx)
    }

    AsyncFunction("unlockSecrets") { title: String, cancel: String, promise: Promise ->
      unlock(title, cancel, promise)
    }

    AsyncFunction("clearSecrets") {
      BiometricKeyCrypto.clear(ctx)
    }
  }

  // USE_BIOMETRIC is declared by the app manifest (app.json android.permissions);
  // the library module's own manifest cannot see it, hence the lint suppression.
  @SuppressLint("MissingPermission")
  private fun unlock(title: String, cancel: String, promise: Promise) {
    val activity = appContext.currentActivity
    if (activity == null) {
      promise.resolve(null)
      return
    }
    val executor = activity.mainExecutor
    val done = AtomicBoolean(false)
    fun finish(value: String?) {
      if (done.compareAndSet(false, true)) promise.resolve(value)
    }

    activity.runOnUiThread {
      try {
        val cipher = BiometricKeyCrypto.unlockCipher(ctx)
        if (cipher == null) {
          finish(null)
          return@runOnUiThread
        }
        val builder = BiometricPrompt.Builder(activity).setTitle(title)
        if (Build.VERSION.SDK_INT >= 30) {
          builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
        }
        // Mandatory with BIOMETRIC_STRONG only (no device credential): Builder.build() throws otherwise.
        builder.setNegativeButton(cancel.ifEmpty { "Cancel" }, executor) { _, _ -> finish(null) }
        builder.build().authenticate(
          BiometricPrompt.CryptoObject(cipher),
          CancellationSignal(),
          executor,
          object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) {
              val authenticated = result?.cryptoObject?.cipher
              finish(authenticated?.let { BiometricKeyCrypto.load(ctx, it) })
            }

            override fun onAuthenticationError(code: Int, errString: CharSequence?) {
              finish(null)
            }
          }
        )
      } catch (e: Exception) {
        finish(null)
      }
    }
  }
}
