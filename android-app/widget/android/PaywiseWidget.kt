package app.paywise.mobile.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import android.net.Uri
import app.paywise.mobile.R
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

class PaywiseWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val prefs = context.getSharedPreferences("paywise_widget", Context.MODE_PRIVATE)
        val shown = prefs.getBoolean("enabled", false)
        for (id in ids) {
            val views = RemoteViews(context.packageName, R.layout.paywise_widget)
            views.setTextViewText(R.id.paywise_widget_status, if (shown) prefs.getString("status", "Open PAYWISE to refresh") else "Open PAYWISE to review your payday")
            views.setTextViewText(R.id.paywise_widget_updated, if (shown) prefs.getString("updated", "Last app check") else "Financial details hidden")
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse("paywise://home")).setPackage(context.packageName)
            views.setOnClickPendingIntent(R.id.paywise_widget_root, PendingIntent.getActivity(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
            manager.updateAppWidget(id, views)
        }
    }
    companion object {
        fun refresh(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, PaywiseWidget::class.java))
            PaywiseWidget().onUpdate(context, manager, ids)
        }
    }
}
class PaywiseWidgetModule(private val context: ReactApplicationContext): ReactContextBaseJavaModule(context) {
    override fun getName() = "PaywiseWidget"
    @ReactMethod fun update(enabled: Boolean, status: String, updated: String) {
        context.getSharedPreferences("paywise_widget", Context.MODE_PRIVATE).edit()
            .putBoolean("enabled", enabled).putString("status", if (enabled) status.take(80) else "")
            .putString("updated", if (enabled) updated.take(80) else "").apply()
        PaywiseWidget.refresh(context)
    }
}
class PaywiseWidgetPackage: ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(PaywiseWidgetModule(context))
    override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
