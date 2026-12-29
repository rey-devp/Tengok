package dev.tengok.sdk

import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit

/**
 * Tengok Android SDK (skeleton, A4).
 *
 * Sends the same JSON contract as the web tracker to
 * POST /api/v1/collect?key=<apiKey>. This module intentionally depends
 * only on the Android framework + org.json so it can be dropped into an
 * app module without extra network dependencies.
 */
class Tengok private constructor(context: Context, private val config: Config) {
    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private val queue = ArrayDeque<JSONObject>()
    private val executor: ScheduledExecutorService = Executors.newSingleThreadScheduledExecutor()
    @Volatile private var started = false

    data class Config(
        val apiKey: String,
        val endpoint: String = "http://localhost:3001/api/v1/collect",
        val platform: String = "android",
        val appVersion: String? = null,
        val batchIntervalMs: Long = 5_000,
        val maxBatch: Int = 200,
    )

    private val sessionId: String by lazy {
        prefs.getString(KEY_SESSION, null) ?: UUID.randomUUID().toString().also {
            prefs.edit().putString(KEY_SESSION, it).apply()
        }
    }

    private val visitorId: String by lazy {
        prefs.getString(KEY_VISITOR, null) ?: UUID.randomUUID().toString().also {
            prefs.edit().putString(KEY_VISITOR, it).apply()
        }
    }

    fun start() {
        if (started) return
        started = true
        executor.scheduleWithFixedDelay({ flush() }, config.batchIntervalMs, config.batchIntervalMs, TimeUnit.MILLISECONDS)
    }

    fun stop() {
        started = false
        flush()
        executor.shutdown()
    }

    /** Record a view/screen entry. Call on screen resume/navigation. */
    fun trackScreen(screenName: String) {
        enqueue(
            baseEvent(type = "click", screenName = screenName).apply {
                put("selector", "screen_view")
            },
        )
    }

    fun trackClick(
        screenName: String,
        x: Int,
        y: Int,
        selector: String? = null,
        elementKey: String? = null,
        menuKey: String? = null,
    ) {
        enqueue(
            baseEvent(type = "click", screenName = screenName).apply {
                put("x", x.coerceIn(0, 10_000))
                put("y", y.coerceIn(0, 10_000))
                put("pageX", x.coerceIn(0, 100_000))
                put("pageY", y.coerceIn(0, 100_000))
                selector?.let { put("selector", it.take(500)) }
                elementKey?.let { put("elementKey", it.take(120)) }
                menuKey?.let { put("menuKey", it.take(80)) }
            },
        )
    }

    fun trackScroll(screenName: String, scrollDepth: Int) {
        enqueue(
            baseEvent(type = "scroll", screenName = screenName).apply {
                put("scrollDepth", scrollDepth.coerceIn(0, 100))
            },
        )
    }

    private fun baseEvent(type: String, screenName: String): JSONObject {
        val metrics = context.resources.displayMetrics
        val widthPx = metrics.widthPixels
        val heightPx = metrics.heightPixels
        return JSONObject().apply {
            put("type", type)
            put("path", screenName)
            put("sessionId", sessionId)
            put("visitorId", visitorId)
            put("device", if (widthPx < 640) "mobile" else if (widthPx < 1024) "tablet" else "desktop")
            put("platform", config.platform)
            config.appVersion?.let { put("appVersion", it.take(64)) }
            put("screenName", screenName)
            put("screenW", widthPx)
            put("screenH", heightPx)
            put("locale", Locale.getDefault().toLanguageTag().take(35))
            put("viewportW", widthPx.coerceIn(1, 10_000))
            put("viewportH", heightPx.coerceIn(1, 10_000))
            put("documentW", widthPx.coerceIn(1, 100_000))
            put("documentH", heightPx.coerceIn(1, 200_000))
            put("ts", System.currentTimeMillis())
        }
    }

    @Synchronized
    private fun enqueue(event: JSONObject) {
        queue.addLast(event)
        if (queue.size >= config.maxBatch) flush()
    }

    @Synchronized
    fun flush() {
        if (queue.isEmpty()) return
        val batch = queue.toList()
        queue.clear()
        val body = JSONObject().put("events", JSONArray(batch)).toString()
        executor.execute {
            var connection: HttpURLConnection? = null
            try {
                val url = URL("${config.endpoint}?key=${config.apiKey}")
                connection = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    setRequestProperty("Content-Type", "text/plain; charset=utf-8")
                    setRequestProperty("User-Agent", "TengokAndroid/${Build.VERSION.RELEASE}")
                    doOutput = true
                    connectTimeout = 10_000
                    readTimeout = 10_000
                }
                connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
                connection.inputStream.readBytes()
            } catch (_: Exception) {
                // Best-effort delivery matches the web SDK: drop failed batches
                // rather than blocking the host app.
                synchronized(this) {
                    // Re-queue at the front, bounded to avoid unbounded growth.
                    val restored = batch.take(50)
                    queue.addAll(0, restored)
                }
            } finally {
                connection?.disconnect()
            }
        }
    }

    companion object {
        private const val PREFS = "tengok_sdk"
        private const val KEY_SESSION = "tengok_sid"
        private const val KEY_VISITOR = "tengok_vid"

        @Volatile private var instance: Tengok? = null

        fun init(context: Context, config: Config): Tengok =
            instance ?: Tengok(context.applicationContext, config).also { instance = it }

        fun get(): Tengok? = instance
    }
}
