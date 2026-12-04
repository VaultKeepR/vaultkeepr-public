package xyz.vaultkeepr.app.autofill

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.security.keystore.StrongBoxUnavailableException
import android.util.Base64
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.ProviderException
import java.security.spec.MGF1ParameterSpec
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.OAEPParameterSpec
import javax.crypto.spec.PSource
import javax.crypto.spec.SecretKeySpec

/**
 * Hardware-wrapped storage for the biometric unlock secrets (C7): the vault master key and master
 * password, as one JSON document {"key": hex, "pwd": string}.
 *
 * The document is AES-GCM encrypted under a random content key K. K is wrapped with an RSA-2048
 * key pair in AndroidKeyStore (StrongBox when available, TEE otherwise) whose private half needs a
 * BIOMETRIC_STRONG authentication for every use. Saving uses the public half only, so it never
 * prompts; reading goes through BiometricPrompt.CryptoObject. No plaintext secret is kept on disk.
 */
object BiometricKeyCrypto {
  private const val WRAP_ALIAS = "vk_bio_wrap_v1"
  private const val PREFS = "vk_bio_store"
  private const val KEY_WRAPPED = "wrapped"
  private const val KEY_BLOB = "blob"
  private const val KEY_IV = "iv"
  private const val GCM_TAG_BITS = 128
  private const val RSA_OAEP = "RSA/ECB/OAEPPadding"
  private const val AES_GCM = "AES/GCM/NoPadding"

  // Same parameters on both sides of the wrap: the public-key wrap in save() and the
  // AndroidKeyStore unwrap in unlockCipher()/load().
  private val OAEP_SPEC = OAEPParameterSpec(
    "SHA-256", "MGF1", MGF1ParameterSpec.SHA1, PSource.PSpecified.DEFAULT
  )

  private fun keyStore(): KeyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

  private fun ensureWrapKey(ctx: Context) {
    val ks = keyStore()
    if (ks.containsAlias(WRAP_ALIAS) && !isInvalidated(ks)) return
    // A key invalidated by a biometric enrollment change can never unwrap: replace it.
    ks.deleteEntry(WRAP_ALIAS)
    val strongBoxFeature = Build.VERSION.SDK_INT >= 31 &&
      ctx.packageManager.hasSystemFeature(PackageManager.FEATURE_STRONGBOX_KEYSTORE)
    if (strongBoxFeature) {
      try {
        generateWrapKey(strongBox = true)
        return
      } catch (e: StrongBoxUnavailableException) {
        ks.deleteEntry(WRAP_ALIAS)
      } catch (e: ProviderException) {
        ks.deleteEntry(WRAP_ALIAS)
      }
    }
    generateWrapKey(strongBox = false)
  }

  private fun isInvalidated(ks: KeyStore): Boolean {
    val privateKey = ks.getKey(WRAP_ALIAS, null) as? PrivateKey ?: return true
    return try {
      Cipher.getInstance(RSA_OAEP).init(Cipher.DECRYPT_MODE, privateKey, OAEP_SPEC)
      false
    } catch (e: KeyPermanentlyInvalidatedException) {
      true
    } catch (e: Exception) {
      false
    }
  }

  private fun generateWrapKey(strongBox: Boolean) {
    val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, "AndroidKeyStore")
    val builder = KeyGenParameterSpec.Builder(WRAP_ALIAS, KeyProperties.PURPOSE_DECRYPT)
      .setKeySize(2048)
      .setDigests(KeyProperties.DIGEST_SHA256)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_RSA_OAEP)
      .setUserAuthenticationRequired(true)
      .setInvalidatedByBiometricEnrollment(true)
    if (Build.VERSION.SDK_INT >= 30) {
      builder.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG)
    } else {
      @Suppress("DEPRECATION")
      builder.setUserAuthenticationValidityDurationSeconds(-1)
    }
    if (strongBox) builder.setIsStrongBoxBacked(true)
    generator.initialize(builder.build())
    generator.generateKeyPair()
  }

  private fun b64(bytes: ByteArray): String = Base64.encodeToString(bytes, Base64.NO_WRAP)

  /** Wraps and stores the secrets. Uses the public key only: no biometric prompt. */
  fun save(ctx: Context, json: String): Boolean {
    ensureWrapKey(ctx)
    val publicKey = keyStore().getCertificate(WRAP_ALIAS).publicKey
    val contentKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()

    val wrapCipher = Cipher.getInstance(RSA_OAEP)
    wrapCipher.init(Cipher.ENCRYPT_MODE, publicKey, OAEP_SPEC)
    val wrapped = wrapCipher.doFinal(contentKey.encoded)

    val cipher = Cipher.getInstance(AES_GCM)
    cipher.init(Cipher.ENCRYPT_MODE, contentKey)
    val ct = cipher.doFinal(json.toByteArray(Charsets.UTF_8))

    return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putString(KEY_WRAPPED, b64(wrapped))
      .putString(KEY_BLOB, b64(ct))
      .putString(KEY_IV, b64(cipher.iv))
      .commit()
  }

  /**
   * Cipher to hand to BiometricPrompt as a CryptoObject. Null when nothing is stored, or when the
   * key was invalidated by a biometric enrollment change (the stored secrets are then cleared).
   */
  fun unlockCipher(ctx: Context): Cipher? {
    if (!hasData(ctx)) return null
    return try {
      val privateKey = keyStore().getKey(WRAP_ALIAS, null) as? PrivateKey ?: return null
      Cipher.getInstance(RSA_OAEP).apply { init(Cipher.DECRYPT_MODE, privateKey, OAEP_SPEC) }
    } catch (e: KeyPermanentlyInvalidatedException) {
      clear(ctx)
      null
    } catch (e: Exception) {
      null
    }
  }

  /** Decrypts the secrets with a cipher the user has just authenticated for. */
  fun load(ctx: Context, authenticated: Cipher): String? {
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val wrapped = prefs.getString(KEY_WRAPPED, null) ?: return null
    val blob = prefs.getString(KEY_BLOB, null) ?: return null
    val iv = prefs.getString(KEY_IV, null) ?: return null
    val keyBytes = try {
      authenticated.doFinal(Base64.decode(wrapped, Base64.NO_WRAP))
    } catch (e: Exception) {
      return null
    }
    return try {
      val cipher = Cipher.getInstance(AES_GCM)
      cipher.init(
        Cipher.DECRYPT_MODE,
        SecretKeySpec(keyBytes, "AES"),
        GCMParameterSpec(GCM_TAG_BITS, Base64.decode(iv, Base64.NO_WRAP))
      )
      String(cipher.doFinal(Base64.decode(blob, Base64.NO_WRAP)), Charsets.UTF_8)
    } catch (e: Exception) {
      null
    } finally {
      keyBytes.fill(0)
    }
  }

  fun hasData(ctx: Context): Boolean {
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    return prefs.contains(KEY_BLOB) && prefs.contains(KEY_WRAPPED) && prefs.contains(KEY_IV)
  }

  /** Removes the stored secrets and the wrapping key. */
  fun clear(ctx: Context) {
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().commit()
    try {
      keyStore().deleteEntry(WRAP_ALIAS)
    } catch (_: Exception) {
    }
  }
}
