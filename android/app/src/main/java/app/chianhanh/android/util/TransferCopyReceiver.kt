package app.chianhanh.android.util

import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.widget.Toast

class TransferCopyReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val label = intent.getStringExtra(EXTRA_LABEL).orEmpty().ifBlank { "ChiaNhanh" }
        val value = intent.getStringExtra(EXTRA_VALUE).orEmpty()
        if (value.isBlank()) return

        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        clipboard?.setPrimaryClip(ClipData.newPlainText(label, value))
        Toast.makeText(context, "Đã chép $label: $value", Toast.LENGTH_SHORT).show()
    }

    companion object {
        const val EXTRA_LABEL = "extra_copy_label"
        const val EXTRA_VALUE = "extra_copy_value"
    }
}
