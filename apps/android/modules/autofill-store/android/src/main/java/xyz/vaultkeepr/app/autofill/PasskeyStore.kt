package xyz.vaultkeepr.app.autofill

import android.util.Base64
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.nio.ByteBuffer
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.Signature
import java.security.spec.PKCS8EncodedKeySpec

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
    Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)

  fun b64UrlDecode(s: String): ByteArray = try {
    Base64.decode(s, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
  } catch (_: IllegalArgumentException) {
    Base64.decode(s, Base64.DEFAULT)
  }

  fun hexToBytes(hex: String): ByteArray {
    val out = ByteArray(hex.length / 2)
    for (i in out.indices) {
      out[i] = ((Character.digit(hex[i * 2], 16) shl 4) + Character.digit(hex[i * 2 + 1], 16)).toByte()
    }
    return out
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

  fun rpMatches(rpId: String, entryRpId: String): Boolean {
    if (rpId.isBlank() || entryRpId.isBlank()) return false
    val a = rpId.lowercase().removePrefix("www.")
    val b = entryRpId.lowercase().removePrefix("www.")
    return b == a || b.endsWith(".$a")
  }

  /**
   * Builds the FIDO2 assertion JSON: authData (rpIdHash + UP|UV flags + counter++) || SHA256 of
   * clientDataJSON, signed ES256 (SHA256withECDSA over authData||clientDataHash) with the
   * entry's PKCS8 key — matching the extension's signPasskeyAssertion.
   */
  fun buildAssertionJson(entry: JSONObject, challenge: ByteArray): String? {
    return try {
      val rpId = entry.optString("rpId")
      val md = MessageDigest.getInstance("SHA-256")
      val counter = entry.optInt("counter", 0) + 1

      val authData = ByteBuffer.allocate(37)
      authData.put(md.digest(rpId.toByteArray(Charsets.UTF_8)))
      authData.put(0x05) // UP (user present) | UV (user verified via the biometric gate)
      authData.putInt(counter)
      val authDataBytes = authData.array()

      val clientData = JSONObject()
        .put("type", "webauthn.get")
        .put("challenge", b64Url(challenge))
        .put("origin", "https://$rpId")
        .put("crossOrigin", false)
      val clientDataBytes = clientData.toString().toByteArray(Charsets.UTF_8)
      val clientDataHash = md.digest(clientDataBytes)

      val signed = authDataBytes.plus(clientDataHash)
      val keyFactory = KeyFactory.getInstance("EC")
      val privateKey = keyFactory.generatePrivate(PKCS8EncodedKeySpec(hexToBytes(entry.getString("privateKeyHex"))))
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
          put("clientDataJSON", b64Url(clientDataBytes))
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
