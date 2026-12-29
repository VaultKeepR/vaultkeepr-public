package xyz.vaultkeepr.app.autofill

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.security.MessageDigest

class PasskeyStoreTest {

  @Test
  fun rpMatchesAcceptsOnlyExactCanonicalValue() {
    assertTrue(PasskeyStore.rpMatches("example.com", "example.com"))
    assertTrue(PasskeyStore.rpMatches("sub.example.com", "sub.example.com"))
  }

  @Test
  fun rpMatchesRejectsWhitespacePaddedValues() {
    assertFalse(PasskeyStore.rpMatches("example.com", " example.com "))
    assertFalse(PasskeyStore.rpMatches(" example.com ", "example.com"))
    assertFalse(PasskeyStore.rpMatches(" example.com ", " example.com "))
    assertFalse(PasskeyStore.rpMatches("example.com", "example.com "))
  }

  @Test
  fun rpMatchesRejectsCaseVariants() {
    assertFalse(PasskeyStore.rpMatches("example.com", "Example.COM"))
    assertFalse(PasskeyStore.rpMatches("Example.com", "example.com"))
  }

  @Test
  fun rpMatchesRejectsSuffixAndPrefixVariants() {
    assertFalse(PasskeyStore.rpMatches("example.com", "login.example.com"))
    assertFalse(PasskeyStore.rpMatches("login.example.com", "example.com"))
    assertFalse(PasskeyStore.rpMatches("example.com", "www.example.com"))
    assertFalse(PasskeyStore.rpMatches("example.com", "example.com.evil"))
  }

  @Test
  fun rpMatchesRejectsMissingBlankOrNonCanonicalValues() {
    assertFalse(PasskeyStore.rpMatches("", "example.com"))
    assertFalse(PasskeyStore.rpMatches("example.com", ""))
    assertFalse(PasskeyStore.rpMatches("", ""))
    assertFalse(PasskeyStore.rpMatches(" ", " "))
  }

  @Test
  fun rpIdFromRequestJsonHandlesPresentMissingAndInvalidValues() {
    assertNull(PasskeyStore.rpIdFromRequestJson(null))
    assertNull(PasskeyStore.rpIdFromRequestJson(""))
    assertNull(PasskeyStore.rpIdFromRequestJson("{\"challenge\":\"AAAA\"}"))
    assertNull(PasskeyStore.rpIdFromRequestJson("{\"rpId\":\"\"}"))
    assertNull(PasskeyStore.rpIdFromRequestJson("{not json"))
    assertEquals("example.com", PasskeyStore.rpIdFromRequestJson("{\"rpId\":\"example.com\"}"))
    assertEquals(
      "example.com",
      PasskeyStore.rpIdFromRequestJson("{\"rp\":{\"id\":\"example.com\"}}")
    )
    // Parsed raw: matching rejects non-canonical whitespace and case rather than normalizing.
    val spaced = PasskeyStore.rpIdFromRequestJson("{\"rpId\":\" example.com \"}")
    assertEquals(" example.com ", spaced)
    assertFalse(PasskeyStore.rpMatches(spaced!!, "example.com"))
    val mixed = PasskeyStore.rpIdFromRequestJson("{\"rpId\":\"Example.COM\"}")
    assertFalse(PasskeyStore.rpMatches(mixed!!, "example.com"))
  }

  private fun passkeyEntry(rpId: String): JSONObject = JSONObject()
    .put("id", "entry-1")
    .put("rpId", rpId)
    .put("userName", "alice")
    .put("userId", "YWxpY2U")
    .put("credentialId", "credential-1")
    .put("privateKeyHex", "11".repeat(32))
    .put("counter", 0)

  @Test
  fun buildAssertionJsonHashesTheExactRequestRpId() {
    val requestRpId = "example.com"
    assertTrue(PasskeyStore.rpMatches(requestRpId, requestRpId))
    val assertion = PasskeyStore.buildAssertionJson(
      passkeyEntry(requestRpId),
      byteArrayOf(1, 2, 3, 4),
      "android:apk-key-hash:test"
    )
    val response = JSONObject(assertion!!).getJSONObject("response")
    val authData = PasskeyStore.b64UrlDecode(response.getString("authenticatorData"))
    val expectedHash = MessageDigest.getInstance("SHA-256")
      .digest(requestRpId.toByteArray(Charsets.UTF_8))
    assertEquals(37, authData.size)
    assertEquals(expectedHash.toList(), authData.copyOfRange(0, 32).toList())
  }

  @Test
  fun buildAssertionJsonRefusesNonCanonicalEntryRpId() {
    assertNull(
      PasskeyStore.buildAssertionJson(
        passkeyEntry(" example.com "),
        byteArrayOf(1, 2, 3, 4),
        "android:apk-key-hash:test"
      )
    )
    assertNull(
      PasskeyStore.buildAssertionJson(
        passkeyEntry(""),
        byteArrayOf(1, 2, 3, 4),
        "android:apk-key-hash:test"
      )
    )
  }
}
