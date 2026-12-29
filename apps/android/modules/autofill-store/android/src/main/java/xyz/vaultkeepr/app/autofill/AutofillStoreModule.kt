package xyz.vaultkeepr.app.autofill

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.autofill.AutofillManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AutofillStoreModule : Module() {
  private val ctx: Context
    get() = requireNotNull(appContext.reactContext?.applicationContext)

  override fun definition() = ModuleDefinition {
    Name("AutofillStore")

    // Passkey cache for the credential provider service (separate key, same AES layer).
    Function("savePasskeys") { json: String ->
      AutofillCrypto.savePasskeys(ctx, json)
      true
    }

    Function("hasPasskeys") {
      AutofillCrypto.hasPasskeys(ctx)
    }

    Function("clearPasskeys") {
      AutofillCrypto.clearPasskeys(ctx)
    }

    Function("becomeCredentialProvider") {
      if (Build.VERSION.SDK_INT < 34) return@Function false
      try {
        ctx.startActivity(
          Intent("android.settings.REQUEST_CREATE_CREDENTIAL_PROVIDER")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        true
      } catch (e: Exception) {
        false
      }
    }

    Function("saveCredentials") { json: String ->
      AutofillCrypto.save(ctx, json)
      true
    }

    Function("clearCredentials") {
      AutofillCrypto.clear(ctx)
    }

    Function("hasCredentials") {
      AutofillCrypto.hasData(ctx)
    }

    Function("isAutofillActive") {
      val afm = ctx.getSystemService(AutofillManager::class.java)
      afm?.hasEnabledAutofillServices() ?: false
    }

    Function("openAutofillSettings") {
      val component = "${ctx.packageName}/${VaultKeeperAutofillService::class.java.name}"
      try {
        ctx.startActivity(
          Intent(Settings.ACTION_REQUEST_SET_AUTOFILL_SERVICE)
            .setData(Uri.parse("package:$component"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
      } catch (e: Exception) {
        ctx.startActivity(
          Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
      }
    }
  }
}
