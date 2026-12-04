package xyz.vaultkeepr.app.autofill

import org.json.JSONArray
import org.json.JSONObject

/**
 * Credential metadata parsing and matching, shared by the autofill service (inline suggestions,
 * no auth) and the unlock activity (full picker after biometric). Metadata and secret caches keep
 * the same array order, so an entry's index is valid in both.
 */
object AutofillMatch {

  data class Entry(val index: Int, val title: String, val username: String, val url: String) {
    val host: String get() = hostOf(url)
  }

  /** Parses the metadata cache: one Entry per JSON array slot, index-aligned with the secret cache. */
  fun parseMetadata(json: String): List<Entry> {
    val arr = JSONArray(json)
    val out = ArrayList<Entry>(arr.length())
    for (i in 0 until arr.length()) {
      val o = arr.optJSONObject(i) ?: continue
      out.add(Entry(i, o.optString("title"), o.optString("username"), o.optString("url")))
    }
    return out
  }

  /** Splits entries into (matched for this page/app, everything else), each sorted host then name. */
  fun match(entries: List<Entry>, domain: String?, pkg: String?): Pair<List<Entry>, List<Entry>> {
    val hint = if (domain == null) appHint(pkg) else null
    val matched = ArrayList<Entry>()
    val others = ArrayList<Entry>()
    for (e in entries) {
      if (e.username.isBlank() && e.title.isBlank()) continue
      val isMatch = e.url.isNotBlank() && when {
        domain != null -> hostMatches(e.url, domain)
        hint != null -> e.host.contains(hint)
        else -> false
      }
      if (isMatch) matched.add(e) else others.add(e)
    }
    val byHostThenName = compareBy<Entry>({ it.host }, { it.username.ifBlank { it.title }.lowercase() })
    return matched.sortedWith(byHostThenName) to others.sortedWith(byHostThenName)
  }

  /**
   * Brand token of a native app's package (com.reddit.frontpage -> "reddit"). Only used when there
   * is no web domain. Heuristic: it can miss or match the wrong entry, so matches are only shown first.
   */
  fun appHint(pkg: String?): String? {
    val generic = setOf("com", "org", "net", "io", "xyz", "app", "apps", "android", "mobile", "google")
    return pkg?.split('.')
      ?.drop(1)
      ?.firstOrNull { it !in generic && it.length >= 4 }
      ?.lowercase()
  }

  fun hostOf(url: String): String = url
    .replace(Regex("^[a-zA-Z][a-zA-Z0-9+.-]*://"), "")
    .substringBefore('/')
    .substringBefore('@')
    .substringBefore(':')
    .lowercase()

  fun hostMatches(url: String, domain: String): Boolean {
    val host = hostOf(url)
    val d = domain.lowercase()
    return host == d || host.endsWith(".$d")
  }

  /** Reads one credential from the (secret) JSON by array index. Null when out of range or blank. */
  fun entryAt(json: String, index: Int): Triple<String, String, String>? {
    val arr = JSONArray(json)
    if (index < 0 || index >= arr.length()) return null
    val o = arr.optJSONObject(index) ?: return null
    val title = o.optString("title").ifBlank { "VaultKeepR" }
    val username = o.optString("username")
    val password = o.optString("password")
    if (username.isBlank() && password.isBlank()) return null
    return Triple(title, username, password)
  }

  fun jsonArrayLength(json: String): Int = runCatching { JSONArray(json).length() }.getOrDefault(0)
}