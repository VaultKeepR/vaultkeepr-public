package xyz.vaultkeepr.app.autofill

import android.content.Context
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.security.keystore.StrongBoxUnavailableException
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.spec.MGF1ParameterSpec
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.OAEPParameterSpec
import javax.crypto.spec.PSource
import javax.crypto.spec.SecretKeySpec

/**
 * At-rest storage for the autofill credential cache (C24).
 *
 * Two layers:
 * - Metadata (title, username, host) is AES-GCM encrypted under a device-private Keystore key that
 *   does NOT require user authentication, so the service can build suggestions without a prompt.
 *   A username/host pair identifies an account; it is not a secret in the Android Keystore sense.
 * - Secrets (password, TOTP) are AES-GCM encrypted under a random content key K, wrapped by an
 *   RSA-2048 key pair whose private half requires a strong biometric for every use
 *   (BiometricPrompt.CryptoObject). Saving only uses the public half; reading prompts.
 */
object AutofillCrypto {
  private const val WRAP_ALIAS = "vk_autofill_wrap_v2"
  private const val METADATA_ALIAS = "vk_autofill_meta_v1"
  private const val LEGACY_ALIAS = "vk_autofill_rest"
  private const val PREFS = "vk_autofill_store"
  private const val PREFS_META = "vk_autofill_meta"
  private const val KEY_BLOB = "blob"
  private const val KEY_IV = "iv"
  private const val KEY_WRAPPED = "wrapped"
  private const val KEY_META_BLOB = "meta_blob"
  private const val KEY_META_IV = "meta_iv"
  private const val GCM_TAG_BITS = 128
  private const val RSA_OAEP = "RSA/ECB/OAEPPadding"

  // Same parameters on both sides of the wrap: the public-key wrap in save()
  // and the AndroidKeyStore unwrap in unlockCipher()/load().
  private val OAEP_SPEC = OAEPParameterSpec(
    "SHA-256", "MGF1", MGF1ParameterSpec.SHA1, PSource.PSpecified.DEFAULT
  )

  private fun keyStore(): KeyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

  private fun ensureWrapKey() {
    if (keyStore().containsAlias(WRAP_ALIAS)) return
    try {
      generateWrapKey(strongBox = true)
    } catch (e: StrongBoxUnavailableException) {
      generateWrapKey(strongBox = false)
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

  /**
   * Device-private AES key for metadata: usable without any user authentication (no
   * setUserAuthenticationRequired), so suggestions can be built without a prompt. It is
   * invalidated by nothing — biometric re-enrollment only affects the secret layer.
   */
  private fun ensureMetadataKey() {
    if (keyStore().containsAlias(METADATA_ALIAS)) return
    val builder = KeyGenParameterSpec.Builder(METADATA_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
      .setKeySize(256)
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    // Android's javax.crypto stubs use Harmony naming: init(), not the JDK's initialize().
    generator.init(builder.build())
    generator.generateKey()
  }

  private fun metadataCipher(mode: Int, iv: ByteArray? = null): Cipher {
    ensureMetadataKey()
    val key = keyStore().getKey(METADATA_ALIAS, null) as javax.crypto.SecretKey
    return Cipher.getInstance("AES/GCM/NoPadding").apply {
      if (mode == Cipher.DECRYPT_MODE) {
        // GCM requires the IV at decrypt time; init without it throws and the
        // whole inline path silently fell back to the dropdown.
        init(mode, key, GCMParameterSpec(GCM_TAG_BITS, iv))
      } else {
        init(mode, key)
      }
    }
  }

  private fun b64(bytes: ByteArray): String = Base64.encodeToString(bytes, Base64.NO_WRAP)

  /**
   * Splits the credential JSON into a metadata cache (no auth required to read) and a secret
   * cache (biometric-bound). Each entry keeps its index so the picker can join both halves.
   */
  fun save(ctx: Context, json: String) {
    ensureWrapKey()
    val publicKey = keyStore().getCertificate(WRAP_ALIAS).publicKey
    val contentKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()

    val wrapCipher = Cipher.getInstance(RSA_OAEP)
    wrapCipher.init(Cipher.ENCRYPT_MODE, publicKey, OAEP_SPEC)
    val wrapped = wrapCipher.doFinal(contentKey.encoded)

    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, contentKey)
    val ct = cipher.doFinal(json.toByteArray(Charsets.UTF_8))

    val stored = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putString(KEY_WRAPPED, b64(wrapped))
      .putString(KEY_BLOB, b64(ct))
      .putString(KEY_IV, b64(cipher.iv))
      .commit()
    if (stored) {
      // Drop the v1 symmetric key, which was readable without any authentication.
      try {
        keyStore().deleteEntry(LEGACY_ALIAS)
      } catch (_: Exception) {
      }
      saveMetadata(ctx, json)
    }
  }

  private fun saveMetadata(ctx: Context, json: String) {
    try {
      val arr = JSONArray(json)
      val meta = JSONArray()
      for (i in 0 until arr.length()) {
        val o = arr.optJSONObject(i) ?: continue
        meta.put(JSONObject().apply {
          put("url", o.optString("url"))
          put("username", o.optString("username"))
          put("title", o.optString("title"))
        })
      }
      val cipher = metadataCipher(Cipher.ENCRYPT_MODE)
      val blob = cipher.doFinal(meta.toString().toByteArray(Charsets.UTF_8))
      ctx.getSharedPreferences(PREFS_META, Context.MODE_PRIVATE).edit()
        .putString(KEY_META_BLOB, b64(blob))
        .putString(KEY_META_IV, b64(cipher.iv))
        .commit()
    } catch (_: Exception) {
    }
  }

  private const val PREFS_PASSKEYS = "vk_autofill_passkeys"

  /**
   * Passkey cache for the credential provider service: same JSON the TS side exports
   * (autofillStorage.ts passkeyCredentialFromEntry). Encrypted under the metadata key so
   * the service can list candidates without a prompt; the biometric gate happens in
   * PasskeyUnlockActivity before any assertion is signed. Kept in a separate prefs file
   * so the password cache format is untouched.
   */
  fun savePasskeys(ctx: Context, json: String) {
    ensureMetadataKey()
    val cipher = metadataCipher(Cipher.ENCRYPT_MODE)
    ctx.getSharedPreferences(PREFS_PASSKEYS, Context.MODE_PRIVATE).edit()
      .putString(KEY_META_BLOB, b64(cipher.doFinal(json.toByteArray(Charsets.UTF_8))))
      .putString(KEY_META_IV, b64(cipher.iv))
      .commit()
  }

  fun loadPasskeys(ctx: Context): String? {
    val prefs = ctx.getSharedPreferences(PREFS_PASSKEYS, Context.MODE_PRIVATE)
    val blob = prefs.getString(KEY_META_BLOB, null) ?: return null
    val iv = prefs.getString(KEY_META_IV, null) ?: return null
    return try {
      val cipher = metadataCipher(Cipher.DECRYPT_MODE, Base64.decode(iv, Base64.NO_WRAP))
      String(cipher.doFinal(Base64.decode(blob, Base64.NO_WRAP)), Charsets.UTF_8)
    } catch (_: Exception) {
      null
    }
  }

  fun hasPasskeys(ctx: Context): Boolean =
    ctx.getSharedPreferences(PREFS_PASSKEYS, Context.MODE_PRIVATE).contains(KEY_META_BLOB)

  fun clearPasskeys(ctx: Context) {
    ctx.getSharedPreferences(PREFS_PASSKEYS, Context.MODE_PRIVATE).edit().clear().commit()
  }

  /** Metadata (url, username, title per entry) readable without any user prompt. Null when absent. */
  fun loadMetadata(ctx: Context): String? {
    val prefs = ctx.getSharedPreferences(PREFS_META, Context.MODE_PRIVATE)
    val blob = prefs.getString(KEY_META_BLOB, null) ?: return null
    val iv = prefs.getString(KEY_META_IV, null) ?: return null
    return try {
      val cipher = metadataCipher(Cipher.DECRYPT_MODE, Base64.decode(iv, Base64.NO_WRAP))
      String(cipher.doFinal(Base64.decode(blob, Base64.NO_WRAP)), Charsets.UTF_8)
    } catch (_: Exception) {
      null
    }
  }

  /**
   * Cipher to hand to BiometricPrompt as a CryptoObject. Null when there is no
   * cache, or when the key was invalidated by a biometric enrollment change.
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

  /** Decrypts the secret cache with a cipher the user has just authenticated for. */
  fun load(ctx: Context, authenticated: Cipher): String? {
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val wrapped = prefs.getString(KEY_WRAPPED, null) ?: return null
    val blob = prefs.getString(KEY_BLOB, null) ?: return null
    val iv = prefs.getString(KEY_IV, null) ?: return null
    return try {
      val keyBytes = authenticated.doFinal(Base64.decode(wrapped, Base64.NO_WRAP))
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(
        Cipher.DECRYPT_MODE,
        SecretKeySpec(keyBytes, "AES"),
        GCMParameterSpec(GCM_TAG_BITS, Base64.decode(iv, Base64.NO_WRAP))
      )
      String(cipher.doFinal(Base64.decode(blob, Base64.NO_WRAP)), Charsets.UTF_8)
    } catch (e: Exception) {
      null
    }
  }

  fun hasData(ctx: Context): Boolean {
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    return prefs.contains(KEY_BLOB) && prefs.contains(KEY_WRAPPED)
  }

  fun clear(ctx: Context) {
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().commit()
    ctx.getSharedPreferences(PREFS_META, Context.MODE_PRIVATE).edit().clear().commit()
  }
}