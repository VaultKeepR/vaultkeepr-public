package xyz.vaultkeepr.app.autofill

import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.math.BigInteger
import java.nio.ByteBuffer
import java.security.AlgorithmParameters
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.PrivateKey
import java.security.Signature
import java.security.spec.ECGenParameterSpec
import java.security.spec.ECParameterSpec
import java.security.spec.ECPrivateKeySpec
import java.security.spec.PKCS8EncodedKeySpec
import java.util.Base64

/**
 * Passkey cache access + WebAuthn assertion building for the credential provider service.
 * Entry JSON comes from the TS export (autofillStorage.ts, PasskeyCredential) — same shape
 * the extension stores in the vault, plus a precomputed userHandle.
 */
object PasskeyStore {
  private const val TAG = "VKPasskeys"

  fun load(ctx: android.content.Context): List<JSONObject> {
    val json = AutofillCrypto.loadPasskeys(ctx) ?: return emptyList()
    return try {
      val arr = JSONArray(json)
      (0 until arr.length()).mapNotNull { arr.optJSONObject(it) }
    } catch (e: Exception) {
      Log.w(TAG, "passkey cache parse failed", e)
      emptyList()
    }
  }

  fun persist(ctx: android.content.Context, entries: List<JSONObject>) {
    val arr = JSONArray()
    for (e in entries) arr.put(e)
    AutofillCrypto.savePasskeys(ctx, arr.toString())
  }

  fun b64Url(bytes: ByteArray): String =
    Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)

  fun b64UrlDecode(s: String): ByteArray = try {
    Base64.getUrlDecoder().decode(s)
  } catch (_: IllegalArgumentException) {
    Base64.getDecoder().decode(s)
  }

  fun hexToBytes(hex: String): ByteArray {
    if (hex.length % 2 != 0) throw IllegalArgumentException("odd hex length")
    val out = ByteArray(hex.length / 2)
    for (i in out.indices) {
      val hi = Character.digit(hex[i * 2], 16)
      val lo = Character.digit(hex[i * 2 + 1], 16)
      if (hi < 0 || lo < 0) throw IllegalArgumentException("invalid hex")
      out[i] = ((hi shl 4) + lo).toByte()
    }
    return out
  }

  /**
   * Vault passkeys store the raw 32-byte P-256 private scalar (packages/core
   * generatePasskeyKeyPair -> bytesToHex(keyPair.privateKey)), not a PKCS8 document.
   * Older/custom exports may still carry PKCS8 DER, which is accepted as a fallback.
   */
  private fun privateKeyFromHex(hex: String): PrivateKey {
    val raw = hexToBytes(hex)
    val keyFactory = KeyFactory.getInstance("EC")
    if (raw.size == 32) {
      val params = AlgorithmParameters.getInstance("EC").apply {
        init(ECGenParameterSpec("secp256r1"))
      }.getParameterSpec(ECParameterSpec::class.java)
      return keyFactory.generatePrivate(ECPrivateKeySpec(BigInteger(1, raw), params))
    }
    return keyFactory.generatePrivate(PKCS8EncodedKeySpec(raw))
  }

  /** rpId of a Google WebAuthn JSON request: {"rp":{"id":"..."}} or {"rpId":"..."}. */
  fun rpIdFromRequestJson(requestJson: String?): String? {
    if (requestJson.isNullOrBlank()) return null
    return try {
      val o = JSONObject(requestJson)
      o.optJSONObject("rp")?.optString("id")?.takeIf { it.isNotBlank() }
        ?: o.optString("rpId").takeIf { it.isNotBlank() }
    } catch (_: Exception) {
      null
    }
  }

  fun challengeFromRequestJson(requestJson: String?): ByteArray? {
    if (requestJson.isNullOrBlank()) return null
    return try {
      val c = JSONObject(requestJson).optString("challenge")
      if (c.isBlank()) null else b64UrlDecode(c)
    } catch (_: Exception) {
      null
    }
  }

  /**
   * rpId must be non-empty, have no leading/trailing whitespace, and match the entry
   * exactly (case-sensitive), like the extension's e.rpId === rpId. We never transform
   * the value, so buildAssertionJson hashes the same bytes the request carried.
   */
  fun isCanonicalRpId(rpId: String): Boolean =
    rpId.isNotEmpty() && rpId == rpId.trim()

  fun rpMatches(rpId: String, entryRpId: String): Boolean =
    isCanonicalRpId(rpId) && isCanonicalRpId(entryRpId) && rpId == entryRpId

  /**
   * Builds the FIDO2 assertion JSON: authData (rpIdHash + UP|UV flags + counter++) || SHA256 of
   * clientDataJSON, signed ES256 (SHA256withECDSA over authData||clientDataHash) with the
   * entry's P-256 private scalar — matching the extension's signPasskeyAssertion.
   *
   * When the caller (privileged browser via Credential Manager) already supplies clientDataHash,
   * that hash is signed directly and no clientDataJSON is emitted, as in
   * androidx.credentials.webauthn.AuthenticatorAssertionResponse.
   */
  fun buildAssertionJson(
    entry: JSONObject,
    challenge: ByteArray,
    origin: String,
    clientDataHash: ByteArray? = null,
  ): String? {
    return try {
      val rpId = entry.optString("rpId")
      if (!isCanonicalRpId(rpId)) return null
      if (clientDataHash == null && origin.isBlank()) return null
      val md = MessageDigest.getInstance("SHA-256")
      val counter = entry.optInt("counter", 0) + 1

      val authData = ByteBuffer.allocate(37)
      authData.put(md.digest(rpId.toByteArray(Charsets.UTF_8)))
      authData.put(0x05) // UP (user present) | UV (user verified via the biometric gate)
      authData.putInt(counter)
      val authDataBytes = authData.array()

      val clientDataBytes: ByteArray? = if (clientDataHash == null) {
        JSONObject()
          .put("type", "webauthn.get")
          .put("challenge", b64Url(challenge))
          .put("origin", origin)
          .put("crossOrigin", false)
          .toString()
          .toByteArray(Charsets.UTF_8)
      } else {
        null
      }
      val signedHash = clientDataHash ?: md.digest(clientDataBytes!!)

      val signed = authDataBytes.plus(signedHash)
      val privateKey = privateKeyFromHex(entry.getString("privateKeyHex"))
      val signer = Signature.getInstance("SHA256withECDSA")
      signer.initSign(privateKey)
      signer.update(signed)
      val signature = signer.sign()

      val credentialId = entry.optString("credentialId")
      val userId = entry.optString("userId")
      val userHandle = try {
        b64UrlDecode(entry.optString("userHandle").ifBlank { userId })
      } catch (_: Exception) {
        userId.toByteArray(Charsets.UTF_8)
      }

      JSONObject().apply {
        put("id", credentialId)
        put("rawId", credentialId)
        put("type", "public-key")
        put("authenticatorAttachment", "platform")
        put("clientExtensionResults", JSONObject())
        put("response", JSONObject().apply {
          put("authenticatorData", b64Url(authDataBytes))
          if (clientDataBytes != null) put("clientDataJSON", b64Url(clientDataBytes))
          put("signature", b64Url(signature))
          put("userHandle", b64Url(userHandle))
        })
      }.toString()
    } catch (e: Exception) {
      Log.w(TAG, "assertion build failed", e)
      null
    }
  }
}
