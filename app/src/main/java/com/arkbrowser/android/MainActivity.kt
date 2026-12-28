package com.arkbrowser.android

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.Context
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.view.View
import android.view.ViewGroup
import android.webkit.*
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {

    lateinit var db: ArkDbHelper
    private lateinit var rootLayout: FrameLayout
    private lateinit var shellWebView: WebView
    private lateinit var contentContainer: FrameLayout
    private val tabViews = linkedMapOf<String, WebView>()
    private var activeTabLabel: String? = null
    private var desktopMode = false
    private var shieldEnabled = true
    private var topInsetPx = 0
    private var bottomInsetPx = 0
    private var shellAtHome = true

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        db = ArkDbHelper(this)
        shieldEnabled = (db.kvGet("shield") ?: "true") == "true"

        rootLayout = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#0D1016"))
        }

        shellWebView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0D1016"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = true
            settings.allowFileAccessFromFileURLs = true
            addJavascriptInterface(ArkBridge(this@MainActivity), "ArkAndroid")
            loadUrl("file:///android_asset/www/index.html")
        }

        contentContainer = FrameLayout(this).apply {
            visibility = View.GONE
        }

        rootLayout.addView(
            shellWebView,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        )
        rootLayout.addView(
            contentContainer,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        )
        setContentView(rootLayout)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val active = activeTabLabel?.let { tabViews[it] }
                if (active != null && contentContainer.visibility == View.VISIBLE && active.canGoBack()) {
                    active.goBack()
                } else if (shellAtHome) {
                    finish()
                } else {
                    shellWebView.evaluateJavascript("window.arkHandleBack && window.arkHandleBack()", null)
                }
            }
        })

        promptLastCrashIfAny()

        intent?.dataString?.let { incoming ->
            if (incoming.startsWith("http://") || incoming.startsWith("https://")) {
                shellWebView.postDelayed({
                    shellWebView.evaluateJavascript(
                        "window.arkOpenExternal && window.arkOpenExternal(${JSONObjectQuote.quote(incoming)})",
                        null
                    )
                }, 600)
            }
        }
    }

    private fun promptLastCrashIfAny() {
        val crash = ArkApp.readCrash(this)
        if (crash.isBlank()) return
        androidx.appcompat.app.AlertDialog.Builder(this)
            .setTitle(getString(R.string.crash_title))
            .setMessage(getString(R.string.crash_message))
            .setPositiveButton(getString(R.string.crash_copy)) { _, _ ->
                ArkApp.copy(this, crash)
                Toast.makeText(this, getString(R.string.crash_copied), Toast.LENGTH_SHORT).show()
                ArkApp.clearCrash(this)
            }
            .setNegativeButton(getString(R.string.crash_later)) { _, _ -> }
            .setCancelable(true)
            .show()
    }

    @SuppressLint("SetJavaScriptEnabled")
    fun openTabWebView(label: String, url: String, topDp: Int, bottomDp: Int) {
        runOnUiThread {
            val density = resources.displayMetrics.density
            topInsetPx = (topDp * density).toInt()
            bottomInsetPx = (bottomDp * density).toInt()
            applyContentMargins()

            val wv = tabViews.getOrPut(label) {
                WebView(this).apply {
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    settings.useWideViewPort = true
                    settings.loadWithOverviewMode = true
                    settings.builtInZoomControls = true
                    settings.displayZoomControls = false
                    applyUserAgent(this)

                    webViewClient = object : WebViewClient() {
                        override fun shouldInterceptRequest(
                            view: WebView?,
                            request: WebResourceRequest?
                        ): WebResourceResponse? {
                            if (shieldEnabled && PrivacyShield.isBlocked(request?.url)) {
                                return PrivacyShield.emptyResponse()
                            }
                            return super.shouldInterceptRequest(view, request)
                        }

                        override fun onPageFinished(view: WebView?, finishedUrl: String?) {
                            val title = view?.title ?: finishedUrl ?: ""
                            if (!finishedUrl.isNullOrBlank()) {
                                db.historyAdd(finishedUrl, title)
                                notifyShellUrl(label, finishedUrl, title)
                            }
                        }
                    }

                    webChromeClient = object : WebChromeClient() {
                        override fun onReceivedTitle(view: WebView?, title: String?) {
                            val u = view?.url ?: return
                            notifyShellUrl(label, u, title ?: u)
                        }
                    }

                    setDownloadListener { dlUrl, userAgent, contentDisposition, mimetype, contentLength ->
                        try {
                            val filename = URLUtil.guessFileName(dlUrl, contentDisposition, mimetype)
                            val req = DownloadManager.Request(Uri.parse(dlUrl)).apply {
                                setMimeType(mimetype)
                                addRequestHeader("User-Agent", userAgent)
                                setTitle(filename)
                                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                                setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename)
                            }
                            val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                            dm.enqueue(req)
                            db.downloadAdd(dlUrl, filename, "started", contentLength)
                            Toast.makeText(this@MainActivity, getString(R.string.download_started, filename), Toast.LENGTH_SHORT).show()
                        } catch (e: Exception) {
                            Toast.makeText(this@MainActivity, getString(R.string.download_failed), Toast.LENGTH_SHORT).show()
                        }
                    }
                    contentContainer.addView(
                        this,
                        FrameLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.MATCH_PARENT
                        )
                    )
                }
            }

            tabViews.forEach { (k, v) -> v.visibility = if (k == label) View.VISIBLE else View.GONE }
            activeTabLabel = label
            contentContainer.visibility = View.VISIBLE
            if (wv.url != url) wv.loadUrl(url)
        }
    }

    fun setShellAtHome(flag: Boolean) {
        shellAtHome = flag
    }

    fun hideWebViews() {
        runOnUiThread {
            contentContainer.visibility = View.GONE
        }
    }

    fun closeTabWebView(label: String) {
        runOnUiThread {
            tabViews.remove(label)?.let { wv ->
                contentContainer.removeView(wv)
                wv.destroy()
            }
            if (activeTabLabel == label) {
                activeTabLabel = null
                contentContainer.visibility = View.GONE
            }
        }
    }

    fun goBack() = runOnUiThread { activeTabLabel?.let { tabViews[it]?.takeIf { w -> w.canGoBack() }?.goBack() } }
    fun goForward() = runOnUiThread { activeTabLabel?.let { tabViews[it]?.takeIf { w -> w.canGoForward() }?.goForward() } }
    fun reload() = runOnUiThread { activeTabLabel?.let { tabViews[it]?.reload() } }
    fun findInPage(query: String) = runOnUiThread { activeTabLabel?.let { tabViews[it]?.findAllAsync(query) } }
    fun setZoom(zoomPercent: Int) = runOnUiThread {
        activeTabLabel?.let { tabViews[it]?.settings?.textZoom = zoomPercent.coerceIn(50, 250) }
    }

    fun setShield(enabled: Boolean) {
        shieldEnabled = enabled
        db.kvSet("shield", enabled.toString())
    }

    fun setDesktopMode(enabled: Boolean) {
        desktopMode = enabled
        runOnUiThread {
            tabViews.values.forEach { wv ->
                applyUserAgent(wv)
                wv.reload()
            }
        }
    }

    fun clearAllWebData() {
        runOnUiThread {
            CookieManager.getInstance().removeAllCookies(null)
            WebStorage.getInstance().deleteAllData()
            tabViews.values.forEach { it.clearCache(true) }
            db.clearAllBrowsingData()
        }
    }

    private fun applyUserAgent(wv: WebView) {
        wv.settings.userAgentString = if (desktopMode) {
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        } else {
            null
        }
    }

    private fun applyContentMargins() {
        val lp = (contentContainer.layoutParams as FrameLayout.LayoutParams).apply {
            topMargin = topInsetPx
            bottomMargin = bottomInsetPx
        }
        contentContainer.layoutParams = lp
    }

    private fun notifyShellUrl(label: String, url: String, title: String) {
        val js = "window.arkOnNativeNav && window.arkOnNativeNav(${JSONObjectQuote.quote(label)}, ${JSONObjectQuote.quote(url)}, ${JSONObjectQuote.quote(title)})"
        shellWebView.post { shellWebView.evaluateJavascript(js, null) }
    }

    override fun onDestroy() {
        tabViews.values.forEach { it.destroy() }
        shellWebView.destroy()
        super.onDestroy()
    }
}

private object JSONObjectQuote {
    fun quote(value: String): String = org.json.JSONObject.quote(value)
}

class ArkBridge(private val activity: MainActivity) {
    @JavascriptInterface fun kvGet(key: String): String? = activity.db.kvGet(key)
    @JavascriptInterface fun kvSet(key: String, value: String) = activity.db.kvSet(key, value)
    @JavascriptInterface fun historyList(query: String, limit: Int): String = activity.db.historyListJson(query, limit)
    @JavascriptInterface fun historyAdd(url: String, title: String): Long = activity.db.historyAdd(url, title)
    @JavascriptInterface fun historyDelete(id: Long) = activity.db.historyDelete(id)
    @JavascriptInterface fun historyClear() = activity.db.historyClear()
    @JavascriptInterface fun bookmarksList(kind: String): String = activity.db.bookmarksListJson(kind)
    @JavascriptInterface fun bookmarksAdd(kind: String, url: String, title: String) = activity.db.bookmarksAdd(kind, url, title)
    @JavascriptInterface fun bookmarksDelete(id: Long) = activity.db.bookmarksDelete(id)
    @JavascriptInterface fun downloadsList(): String = activity.db.downloadsListJson()
    @JavascriptInterface fun downloadsClear() = activity.db.downloadsClear()
    @JavascriptInterface fun clearBrowsingData() = activity.clearAllWebData()
    @JavascriptInterface fun tabOpen(label: String, url: String, topDp: Int, bottomDp: Int) = activity.openTabWebView(label, url, topDp, bottomDp)
    @JavascriptInterface fun tabHideAll() = activity.hideWebViews()
    @JavascriptInterface fun tabClose(label: String) = activity.closeTabWebView(label)
    @JavascriptInterface fun goBack() = activity.goBack()
    @JavascriptInterface fun goForward() = activity.goForward()
    @JavascriptInterface fun reload() = activity.reload()
    @JavascriptInterface fun findInPage(query: String) = activity.findInPage(query)
    @JavascriptInterface fun setZoom(percent: Int) = activity.setZoom(percent)
    @JavascriptInterface fun setShield(enabled: Boolean) = activity.setShield(enabled)
    @JavascriptInterface fun setDesktopMode(enabled: Boolean) = activity.setDesktopMode(enabled)
    @JavascriptInterface fun setAtHome(flag: Boolean) { activity.setShellAtHome(flag) }
    @JavascriptInterface fun lastCrash(): String = ArkApp.readCrash(activity)
    @JavascriptInterface fun copyText(text: String) { ArkApp.copy(activity, text) }
    @JavascriptInterface fun appVersion(): String = BuildConfig.VERSION_NAME
}
