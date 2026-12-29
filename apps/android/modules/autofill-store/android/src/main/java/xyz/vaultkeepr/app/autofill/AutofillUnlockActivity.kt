package xyz.vaultkeepr.app.autofill

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.service.autofill.Dataset
import android.text.Editable
import android.text.TextWatcher
import android.view.View
import android.view.ViewGroup
import android.view.autofill.AutofillId
import android.view.autofill.AutofillManager
import android.view.autofill.AutofillValue
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.ListView
import android.widget.RemoteViews
import android.widget.TextView
import org.json.JSONArray
import javax.crypto.Cipher

/**
 * Autofill authentication activity: biometric gate, then a searchable picker over the
 * vault's credentials. The chosen credential is returned as a Dataset (dataset-level auth).
 */
class AutofillUnlockActivity : Activity() {

  private data class Credential(
    val title: String,
    val username: String,
    val password: String,
    val host: String,
  ) {
    val primary: String get() = username.ifBlank { title }
    val secondary: String get() = host.ifBlank { title }
  }

  private var usernameId: AutofillId? = null
  private var passwordId: AutofillId? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    authenticate()
  }

  // USE_BIOMETRIC is declared by the app manifest (app.json android.permissions);
  // the library module's own manifest cannot see it, hence the lint suppression.
  @SuppressLint("MissingPermission")
  private fun authenticate() {
    // Null when there is no cache or the biometric enrollment changed: reopen the vault in the app.
    val cipher = AutofillCrypto.unlockCipher(this)
    if (cipher == null) {
      finishCanceled()
      return
    }
    val builder = BiometricPrompt.Builder(this).setTitle("VaultKeepR")
    if (Build.VERSION.SDK_INT >= 30) {
      builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
    }
    // Mandatory with BIOMETRIC_STRONG only (no device credential): Builder.build() throws otherwise.
    builder.setNegativeButton(
      getString(android.R.string.cancel).ifEmpty { "Annuler" }, mainExecutor
    ) { _, _ -> finishCanceled() }
    builder.build().authenticate(
      BiometricPrompt.CryptoObject(cipher),
      CancellationSignal(),
      mainExecutor,
      object : BiometricPrompt.AuthenticationCallback() {
        override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) {
          val authenticated = result?.cryptoObject?.cipher
          if (authenticated == null) {
            runOnUiThread { finishCanceled() }
            return
          }
          runOnUiThread { showPicker(authenticated) }
        }

        override fun onAuthenticationError(code: Int, errString: CharSequence?) {
          runOnUiThread { finishCanceled() }
        }
      }
    )
  }

  private fun showPicker(authenticated: Cipher) {
    try {
      val json = AutofillCrypto.load(this, authenticated)
      if (json == null) {
        finishCanceled()
        return
      }

      val ids = intent.getParcelableArrayListExtra<AutofillId>(EXTRA_IDS) ?: ArrayList()
      val passwords = intent.getBooleanArrayExtra(EXTRA_PASSWORDS) ?: BooleanArray(ids.size)
      usernameId = ids.getOrNull(passwords.indexOfFirst { !it })
      passwordId = ids.getOrNull(passwords.indexOfFirst { it })
      if (usernameId == null && passwordId == null) {
        finishCanceled()
        return
      }

      // Direct-fill mode: an inline chip already chose the entry; only the secret needs unlocking.
      // A stale index (vault changed since the chip was built) falls back to the picker.
      val entryIndex = intent.getIntExtra(EXTRA_ENTRY_INDEX, -1)
      if (entryIndex >= 0) {
        val at = AutofillMatch.entryAt(json, entryIndex)
        if (at != null) {
          val (title, username, password) = at
          fillWith(Credential(title, username, password, ""))
          return
        }
      }

      val (matched, others) = parseCredentials(json, intent.getStringExtra(EXTRA_DOMAIN), intent.getStringExtra(EXTRA_PACKAGE))
      val all = matched + others
      if (all.isEmpty()) {
        finishCanceled()
        return
      }

      setContentView(R.layout.vk_autofill_picker)
      val search = findViewById<EditText>(R.id.vk_picker_search)
      val list = findViewById<ListView>(R.id.vk_picker_list)
      val empty = findViewById<TextView>(R.id.vk_picker_empty)
      findViewById<Button>(R.id.vk_picker_cancel).setOnClickListener { finishCanceled() }

      val adapter = object : ArrayAdapter<Credential>(this, android.R.layout.simple_list_item_2, android.R.id.text1) {
        override fun getView(position: Int, convertView: View?, parent: ViewGroup): View {
          val row = super.getView(position, convertView, parent)
          val c = getItem(position)
          if (c != null) {
            row.findViewById<TextView>(android.R.id.text1).text = c.primary
            row.findViewById<TextView>(android.R.id.text2).text = c.secondary
          }
          return row
        }
      }
      list.adapter = adapter
      list.setOnItemClickListener { _, _, position, _ ->
        adapter.getItem(position)?.let { fillWith(it) }
      }

      fun refresh(query: String) {
        val q = query.trim()
        // Without a query: only the entries that match this page/app. A search covers the whole vault.
        val matches = if (q.isEmpty()) matched.ifEmpty { all } else all.filter { c ->
          c.username.contains(q, ignoreCase = true) ||
            c.host.contains(q, ignoreCase = true) ||
            c.title.contains(q, ignoreCase = true)
        }
        if (matched.isEmpty()) {
          search.hint = getString(R.string.vk_picker_no_match_hint)
        }
        adapter.clear()
        adapter.addAll(matches)
        empty.visibility = if (matches.isEmpty()) View.VISIBLE else View.GONE
      }

      search.addTextChangedListener(object : TextWatcher {
        override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
        override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
          refresh(s?.toString().orEmpty())
        }
        override fun afterTextChanged(s: Editable?) {}
      })
      refresh("")
    } catch (e: Exception) {
      finishCanceled()
    }
  }

  private fun fillWith(c: Credential) {
    val uid = usernameId
    val pid = passwordId
    val builder = Dataset.Builder()
    var filled = false
    if (uid != null && c.username.isNotBlank()) {
      builder.setValue(uid, AutofillValue.forText(c.username), presentation(c))
      filled = true
    }
    if (pid != null && c.password.isNotBlank()) {
      builder.setValue(pid, AutofillValue.forText(c.password), presentation(c))
      filled = true
    }
    if (!filled) {
      finishCanceled()
      return
    }
    setResult(RESULT_OK, Intent().putExtra(AutofillManager.EXTRA_AUTHENTICATION_RESULT, builder.build()))
    finish()
  }

  private fun presentation(c: Credential): RemoteViews {
    val label = if (c.username.isNotBlank()) "${c.title} — ${c.username}" else c.title
    return RemoteViews(packageName, R.layout.vk_autofill_dataset).apply {
      setTextViewText(R.id.vk_autofill_text, label)
    }
  }

  private fun parseCredentials(
    json: String,
    domain: String?,
    pkg: String?,
  ): Pair<List<Credential>, List<Credential>> {
    val matched = ArrayList<Credential>()
    val others = ArrayList<Credential>()
    val hint = if (domain == null) appHint(pkg) else null
    val arr = JSONArray(json)
    for (i in 0 until arr.length()) {
      val o = arr.optJSONObject(i) ?: continue
      val url = o.optString("url")
      val username = o.optString("username")
      val password = o.optString("password")
      if (username.isBlank() && password.isBlank()) continue
      val title = o.optString("title").ifBlank { "VaultKeepR" }
      val c = Credential(title, username, password, hostOf(url))
      val isMatch = url.isNotBlank() && when {
        domain != null -> hostMatches(url, domain)
        hint != null -> hostOf(url).contains(hint)
        else -> false
      }
      if (isMatch) matched.add(c) else others.add(c)
    }
    val byHostThenName = compareBy<Credential>({ it.host }, { it.primary.lowercase() })
    return matched.sortedWith(byHostThenName) to others.sortedWith(byHostThenName)
  }

  /**
   * Brand token of a native app's package (com.reddit.frontpage -> "reddit"). Only used when there is
   * no web domain. Heuristic: it can miss or match the wrong entry, so matches are only shown first.
   */
  private fun appHint(pkg: String?): String? {
    val generic = setOf("com", "org", "net", "io", "xyz", "app", "apps", "android", "mobile", "google")
    return pkg?.split('.')
      ?.drop(1)
      ?.firstOrNull { it !in generic && it.length >= 4 }
      ?.lowercase()
  }

  private fun hostOf(url: String): String = url
    .replace(Regex("^[a-zA-Z][a-zA-Z0-9+.-]*://"), "")
    .substringBefore('/')
    .substringBefore('@')
    .substringBefore(':')
    .lowercase()

  private fun hostMatches(url: String, domain: String): Boolean {
    val host = hostOf(url)
    val d = domain.lowercase()
    return host == d || host.endsWith(".$d")
  }

  private fun finishCanceled() {
    setResult(RESULT_CANCELED)
    finish()
  }

  companion object {
    const val EXTRA_IDS = "vk.ids"
    const val EXTRA_PASSWORDS = "vk.passwords"
    const val EXTRA_PACKAGE = "vk.package"
    const val EXTRA_DOMAIN = "vk.domain"
    const val EXTRA_ENTRY_INDEX = "vk.entryIndex"
  }
}
