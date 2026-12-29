package xyz.vaultkeepr.app.autofill

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Intent
import android.graphics.drawable.Icon
import android.os.Build
import android.os.CancellationSignal
import android.service.autofill.AutofillService
import android.service.autofill.Dataset
import android.service.autofill.FillCallback
import android.service.autofill.FillContext
import android.service.autofill.FillRequest
import android.service.autofill.FillResponse
import android.service.autofill.InlinePresentation
import android.service.autofill.SaveCallback
import android.service.autofill.SaveRequest
import android.text.InputType
import android.util.Log
import android.view.View
import android.view.autofill.AutofillId
import android.widget.RemoteViews
import android.app.assist.AssistStructure
import android.view.inputmethod.InlineSuggestionsRequest
import android.widget.inline.InlinePresentationSpec
import androidx.annotation.RequiresApi
import androidx.autofill.inline.v1.InlineSuggestionUi

class VaultKeeperAutofillService : AutofillService() {

  data class FieldTarget(val id: AutofillId, val isPassword: Boolean, val loginLike: Boolean = false)

  override fun onFillRequest(request: FillRequest, cancellationSignal: CancellationSignal, callback: FillCallback) {
    try {
      if (!AutofillCrypto.hasData(this)) {
        callback.onSuccess(null)
        return
      }

      val structure: AssistStructure? = request.fillContexts.lastOrNull()?.structure
      if (structure == null) {
        callback.onSuccess(null)
        return
      }

      val fields = collectFields(structure)
      // Login forms only: a password field, or an identifier field flagged as one. Search bars and
      // other plain text fields get no suggestion, so a credential is never written into them.
      if (fields.none { it.isPassword || it.loginLike }) {
        callback.onSuccess(null)
        return
      }
      if (fields.isEmpty()) {
        callback.onSuccess(null)
        return
      }

      val pkg = structure.activityComponent?.packageName
      val domain = collectWebDomain(structure)
      val usernameId = fields.firstOrNull { !it.isPassword }?.id
      val passwordId = fields.firstOrNull { it.isPassword }?.id
      Log.d(TAG, "fill request: fields=${fields.size} pkg=$pkg domain=$domain")

      // Inline path (Android 11+): suggestions rendered by the IME in the keyboard strip. Metadata
      // is read without any auth prompt, so chips appear the moment the field is focused. Tapping a
      // chip opens AutofillUnlockActivity, which gates the secret behind biometrics and fills directly.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        val inlineRequest = request.inlineSuggestionsRequest
        Log.d(TAG, "inline request: ${inlineRequest != null}")
        if (inlineRequest != null && tryRespondInline(inlineRequest, fields, pkg, domain, callback)) {
          Log.d(TAG, "inline response sent")
          return
        }
        Log.d(TAG, "inline path not used, falling back to dropdown")
      }

      // Fallback: dataset-level authentication. The dropdown shows a single "VaultKeepR" entry;
      // tapping it opens the picker (biometric, then searchable list).
      val intent = Intent(this, AutofillUnlockActivity::class.java)
      intent.putParcelableArrayListExtra(AutofillUnlockActivity.EXTRA_IDS, ArrayList(fields.map { it.id }))
      intent.putExtra(AutofillUnlockActivity.EXTRA_PASSWORDS, fields.map { it.isPassword }.toBooleanArray())
      intent.putExtra(AutofillUnlockActivity.EXTRA_PACKAGE, pkg)
      intent.putExtra(AutofillUnlockActivity.EXTRA_DOMAIN, domain)

      val pendingIntent = PendingIntent.getActivity(
        this,
        1001,
        intent,
        PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
      )

      val dataset = Dataset.Builder().setAuthentication(pendingIntent.intentSender)
      if (usernameId != null) dataset.setValue(usernameId, null, vaultKeeperPresentation())
      if (passwordId != null) dataset.setValue(passwordId, null, vaultKeeperPresentation())

      callback.onSuccess(FillResponse.Builder().addDataset(dataset.build()).build())
    } catch (e: Exception) {
      Log.w(TAG, "onFillRequest failed", e)
      callback.onSuccess(null)
    }
  }

  /**
   * Builds one auth-protected inline dataset per matching credential. Returns false when metadata
   * is missing or nothing matches, so the caller falls back to the generic dropdown dataset.
   */
  @RequiresApi(Build.VERSION_CODES.R)
  private fun tryRespondInline(
    inlineRequest: InlineSuggestionsRequest,
    fields: List<FieldTarget>,
    pkg: String?,
    domain: String?,
    callback: FillCallback,
  ): Boolean {
    val metadataJson = AutofillCrypto.loadMetadata(this) ?: run { Log.d(TAG, "inline: no metadata cache"); return false }
    val entries = AutofillMatch.parseMetadata(metadataJson)
    val (matched, _) = AutofillMatch.match(entries, domain, pkg)
    Log.d(TAG, "inline: entries=${entries.size} matched=${matched.size}")
    if (matched.isEmpty()) return false

    // The IME dictates how many chips it can show and their presentation spec; the service
    // supplies one content (slice) per credential. Without a spec there is nothing to render.
    val maxSuggestions = inlineRequest.maxSuggestionCount.coerceAtLeast(1)
    val spec: InlinePresentationSpec = inlineRequest.inlinePresentationSpecs.firstOrNull()
      ?: run { Log.d(TAG, "inline: no presentation spec from IME"); return false }
    Log.d(TAG, "inline: maxSuggestions=$maxSuggestions")

    val response = FillResponse.Builder()
    var added = 0
    for (entry in matched.take(maxSuggestions)) {
      val dataset = inlineDataset(entry, fields, pkg, domain, spec) ?: continue
      response.addDataset(dataset)
      added++
    }
    if (added == 0) return false
    callback.onSuccess(response.build())
    return true
  }

  /**
   * One dataset = one chip. Values are null here; the pending intent opens AutofillUnlockActivity,
   * which authenticates and returns the real values as a fill dataset.
   */
  @RequiresApi(Build.VERSION_CODES.R)
  @SuppressLint("RestrictedApi") // InlineSuggestionUi.Content.slice is the documented way to pass AndroidX inline content to InlinePresentation.
  private fun inlineDataset(
    entry: AutofillMatch.Entry,
    fields: List<FieldTarget>,
    pkg: String?,
    domain: String?,
    spec: InlinePresentationSpec,
  ): Dataset? {
    if (fields.isEmpty()) return null
    val intent = Intent(this, AutofillUnlockActivity::class.java).apply {
      putExtra(AutofillUnlockActivity.EXTRA_ENTRY_INDEX, entry.index)
      putExtra(AutofillUnlockActivity.EXTRA_PACKAGE, pkg)
      putExtra(AutofillUnlockActivity.EXTRA_DOMAIN, domain)
      putParcelableArrayListExtra(AutofillUnlockActivity.EXTRA_IDS, ArrayList(fields.map { it.id }))
      putExtra(AutofillUnlockActivity.EXTRA_PASSWORDS, fields.map { it.isPassword }.toBooleanArray())
    }
    val pendingIntent = PendingIntent.getActivity(
      this,
      REQUEST_CODE_BASE + entry.index,
      intent,
      PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
    val label = if (entry.username.isNotBlank()) entry.username else entry.title
    val subtitle = if (entry.username.isNotBlank()) entry.title else entry.host

    val content = InlineSuggestionUi.newContentBuilder(pendingIntent)
      // The adaptive launcher icon renders as its plain background layer at chip size
      // (a white circle); the launcher foreground is the actual vault glyph.
      .setStartIcon(Icon.createWithResource(this, R.drawable.vk_autofill_icon))
      .setTitle(label)
      .setSubtitle(subtitle)
      .build()
    // The content's slice carries the pending intent; the spec carries the host IME's styling.
    val presentation = InlinePresentation(content.slice, spec, false)

    // Dropdown fallback for IMEs without inline support: same label, same icon.
    val fallback = RemoteViews(packageName, R.layout.vk_autofill_dataset).apply {
      setTextViewText(R.id.vk_autofill_text, label)
      setImageViewResource(R.id.vk_autofill_icon, R.drawable.vk_autofill_icon)
    }
    val usernameId = fields.firstOrNull { !it.isPassword }?.id
    val passwordId = fields.firstOrNull { it.isPassword }?.id
    val dataset = Dataset.Builder().setAuthentication(pendingIntent.intentSender)
    if (usernameId != null) dataset.setValue(usernameId, null, fallback, presentation)
    if (passwordId != null) dataset.setValue(passwordId, null, fallback, presentation)
    Log.d(TAG, "inline dataset built for entry=${entry.index} label=$label")
    return dataset.build()
  }

  override fun onSaveRequest(request: SaveRequest, callback: SaveCallback) {
    // Saving new credentials from foreign apps is not supported yet.
    callback.onSuccess()
  }

  private fun vaultKeeperPresentation(): RemoteViews =
    RemoteViews(packageName, R.layout.vk_autofill_dataset).apply {
      setTextViewText(R.id.vk_autofill_text, "VaultKeepR — choisir un identifiant")
      setImageViewResource(R.id.vk_autofill_icon, R.drawable.vk_autofill_icon)
    }

  private fun collectFields(structure: AssistStructure): List<FieldTarget> {
    val out = ArrayList<FieldTarget>()
    for (w in 0 until structure.windowNodeCount) {
      val root = structure.getWindowNodeAt(w).rootViewNode ?: continue
      collect(root, out)
    }
    return out
  }

  private fun collect(node: AssistStructure.ViewNode, out: MutableList<FieldTarget>) {
    val id = node.autofillId
    // Fillable text fields: declared by the app/WebView (autofillType), or a text input class (inputType),
    // or an EditText. Native RN/Compose and Chrome web inputs do not all declare the same thing.
    val textClass = (node.inputType and InputType.TYPE_MASK_CLASS) == InputType.TYPE_CLASS_TEXT
    val fillable = node.autofillType == View.AUTOFILL_TYPE_TEXT || textClass ||
      node.className?.contains("EditText") == true
    if (id != null && fillable && node.visibility == View.VISIBLE) {
      val hints = node.autofillHints ?: emptyArray()
      val variation = node.inputType and InputType.TYPE_MASK_VARIATION
      val isPassword = hints.any { it.equals(View.AUTOFILL_HINT_PASSWORD, ignoreCase = true) } ||
        variation == InputType.TYPE_TEXT_VARIATION_PASSWORD ||
        variation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD ||
        variation == InputType.TYPE_NUMBER_VARIATION_PASSWORD ||
        isHtmlPassword(node)
      val loginLike = hints.any {
        it.equals(View.AUTOFILL_HINT_USERNAME, ignoreCase = true) ||
          it.equals(View.AUTOFILL_HINT_EMAIL_ADDRESS, ignoreCase = true)
      } || htmlAttr(node, "type")?.equals("email", ignoreCase = true) == true ||
        listOfNotNull(htmlAttr(node, "name"), htmlAttr(node, "id"), node.idEntry).any { v ->
          LOGIN_WORDS.any { v.contains(it, ignoreCase = true) }
        }
      out.add(FieldTarget(id, isPassword, loginLike))
    }
    for (i in 0 until node.childCount) {
      collect(node.getChildAt(i), out)
    }
  }

  /** Chrome web inputs: the password type is only exposed as an HTML attribute, not as an inputType. */
  private fun isHtmlPassword(node: AssistStructure.ViewNode): Boolean =
    htmlAttr(node, "type")?.equals("password", ignoreCase = true) == true

  /** Chrome web inputs expose their attributes (type, name, id) only through htmlInfo. */
  private fun htmlAttr(node: AssistStructure.ViewNode, key: String): String? =
    node.htmlInfo?.attributes?.firstOrNull { it.first.equals(key, ignoreCase = true) }?.second

  private fun collectWebDomain(structure: AssistStructure): String? {
    for (w in 0 until structure.windowNodeCount) {
      val domain = firstWebDomain(structure.getWindowNodeAt(w).rootViewNode ?: continue)
      if (domain != null) return domain
    }
    return null
  }

  private fun firstWebDomain(node: AssistStructure.ViewNode): String? {
    node.webDomain?.let { return it }
    for (i in 0 until node.childCount) {
      firstWebDomain(node.getChildAt(i))?.let { return it }
    }
    return null
  }

  companion object {
    private const val TAG = "VKAutofill"
    private val LOGIN_WORDS = listOf("user", "mail", "login", "identifiant", "pseudo")
    private const val REQUEST_CODE_BASE = 2000
  }
}